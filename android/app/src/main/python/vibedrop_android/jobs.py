"""The desktop queue, plus the one thing the phone adds: songs may leave no trace.

A song is always downloaded into a private, temporary folder. From there:

  save_local on    it is copied to Music/VibeDrop (or the chosen folder), sent to
                   Telegram when the bot is set up, and the temporary copy is deleted;
  save_local off   it is only sent to Telegram, and the temporary copy is deleted.

The temporary copy outlives its job in one case: save_local is off and Telegram
could not be reached. Deleting it would mean downloading the song again, so it
waits for Retry, and goes away once sent, cleared, or cleaned up by Android.
"""

from __future__ import annotations

import os
import shutil
import time
from pathlib import Path

from app import config
from app.downloader import clean_error, download
from app.i18n import t
from app.jobs import ACTIVE, JobManager, _download_details
from app.telegram import LIMIT_MB, TelegramError, send_audio

from .settings import telegram_ready

NOTIFY_EVERY = 1.0  # seconds between two notification updates


class AndroidJobManager(JobManager):
    def __init__(self, phone, temp: Path) -> None:
        self._phone = phone
        self._temp = Path(temp)
        self._notified = 0.0
        super().__init__()
        self._sweep()

    # ------------------------------------------------------------------ public

    def add(self, urls: list[str]) -> dict:
        result = super().add(urls)
        if result["added"]:
            self._phone.work_started(t("notify.working"))
        return result

    def retry(self, job_id: str) -> dict:
        result = super().retry(job_id)
        self._phone.work_started(t("notify.working"))
        return result

    def resend_telegram(self, job_id: str) -> dict:
        """Queued like a download, so it goes on if the app is put in the background."""
        with self._lock:
            job = self._by_id.get(job_id)
            if job is None:
                raise KeyError(t("job.not_found"))
            if not job.get("file") or job.get("status") != "done":
                raise ValueError(t("job.not_ready"))
            if not telegram_ready(config.load_settings()):
                job.update(telegram="failed", note=t("job.telegram_not_configured"))
                self._save()
                return dict(job)
            job.update(
                status="queued", stage="queued", progress=None, telegram="", note="", resend=True
            )
        self._queue.put(job_id)
        self._save()
        self._phone.work_started(t("notify.working"))
        return dict(job)

    def clear_finished(self) -> dict:
        result = super().clear_finished()
        self._sweep()
        return result

    def delete(self, job_id: str) -> dict:
        result = super().delete(job_id)
        self._sweep()
        return result

    # ------------------------------------------------------------------ worker

    def _process(self, job: dict) -> None:
        self._phone.work_started(t("notify.working"))
        try:
            if job.pop("resend", False):
                self._resend(job)
            else:
                self._download(job)
        except Exception as exc:
            with self._lock:
                job.update(status="error", stage="error", error=clean_error(exc), progress=None)
        finally:
            if not job.get("temp"):
                shutil.rmtree(self._folder(job), ignore_errors=True)
            self._save()
            with self._lock:  # add() appends under the same lock: no job slips in between
                if not self.counts()["active"]:
                    self._phone.work_finished()

    def _download(self, job: dict) -> None:
        settings = config.load_settings()
        keep = settings["save_local"]
        to_telegram = telegram_ready(settings)
        if not keep and not to_telegram:
            raise RuntimeError(t("job.nowhere"))

        path = job.get("temp") or ""
        if not path or not os.path.isfile(path):
            path = self._fetch(job, settings)

        with self._lock:
            # From here on the song exists: if what follows fails, Retry starts here.
            job.update(temp=path, progress=100.0, stage="sending")

        if keep:
            self._keep(job, path, settings, to_telegram)
        else:
            self._telegram_only(job, path, settings)

        with self._lock:
            job.update(status="done", stage="done", progress=100.0, temp="")

    def _fetch(self, job: dict, settings: dict) -> str:
        """Download and convert into the temporary folder."""
        with self._lock:
            job.update(status="downloading", stage="downloading", progress=0.0, error="", note="")
        folder = self._folder(job)
        shutil.rmtree(folder, ignore_errors=True)

        def on_progress(stage: str, percent: float | None) -> None:
            with self._lock:
                job["stage"] = stage
                job["status"] = "converting" if stage == "converting" else "downloading"
                if percent is not None:
                    job["progress"] = round(percent, 1)
            self._notify(job)

        result = download(
            job["url"],
            outdir=folder,
            bitrate=settings["bitrate"],
            on_progress=on_progress,
            cookies=config.cookies_path(),
        )
        with self._lock:
            job.update(
                title=result["title"],
                duration=result["duration"],
                size_mb=round(result["size_mb"], 2),
            )
        return result["file"]

    def _keep(self, job: dict, path: str, settings: dict, to_telegram: bool) -> None:
        """Save the song on the phone and, as on the PC, send it too."""
        name = Path(path).name
        try:
            uri = self._phone.save_song(path, name, settings["output_uri"])
        except Exception as exc:
            raise RuntimeError(t("job.save_failed", error=_reason(exc))) from exc
        with self._lock:
            job.update(file=uri, place=f"{settings['output_dir']}/{name}")

        if not to_telegram:
            with self._lock:
                job.update(telegram="failed", note=t("job.telegram_not_configured"))
            return
        self._send_saved(job, path, settings)

    def _telegram_only(self, job: dict, path: str, settings: dict) -> None:
        """Send the song and keep nothing. Anything short of 'sent' is an error."""
        if os.path.getsize(path) > LIMIT_MB * 1024 * 1024:
            # Retrying cannot help, so this one is not worth the space it takes.
            with self._lock:
                job["temp"] = ""
            raise RuntimeError(t("job.too_big_only", limit=LIMIT_MB))
        with self._lock:
            job["status"] = "sending"
        self._notify(job, force=True)
        try:
            send_audio(
                settings["token"], settings["chat_id"], path, self._caption(job, settings),
                location="",
            )
        except TelegramError as exc:
            raise RuntimeError(t("job.not_sent", error=f"{str(exc).rstrip('.')}.")) from exc
        with self._lock:
            job.update(telegram="sent", file="", place="")

    def _resend(self, job: dict) -> None:
        """Send again a song that is saved on the phone. It stays 'done' whatever happens."""
        folder = self._folder(job)
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / (Path(job.get("place") or "song.mp3").name)
        try:
            if self._phone.fetch_song(job["file"], str(path)):
                self._send_saved(job, str(path), config.load_settings())
            else:
                with self._lock:
                    job.update(telegram="failed", note=t("file.not_found"))
        except Exception as exc:
            with self._lock:
                job.update(telegram="failed", note=t("job.send_failed", error=_reason(exc)))
        finally:
            with self._lock:
                job.update(status="done", stage="done", progress=100.0)

    def _send_saved(self, job: dict, path: str, settings: dict) -> None:
        with self._lock:
            job["status"] = "sending"
        self._notify(job, force=True)
        try:
            outcome = send_audio(
                settings["token"], settings["chat_id"], path, self._caption(job, settings),
                location=job.get("place") or Path(path).name,
            )
            note = t("job.too_big_note") if outcome == "too_big" else ""
        except TelegramError as exc:
            outcome, note = "failed", t("job.telegram_failed", error=exc)
        except Exception as exc:
            outcome, note = "failed", t("job.send_failed", error=clean_error(exc))
        with self._lock:
            job.update(telegram=outcome, note=note)

    # ----------------------------------------------------------------- helpers

    def _caption(self, job: dict, settings: dict) -> str:
        return _download_details(
            job["title"], job["duration"], job["size_mb"], settings["download_details"]
        )

    def _notify(self, job: dict, *, force: bool = False) -> None:
        now = time.monotonic()
        if not force and now - self._notified < NOTIFY_EVERY:
            return
        self._notified = now
        status, percent = job["status"], job.get("progress")
        busy = percent is None or status != "downloading"
        self._phone.work_progress(
            t(f"notify.{status}"),
            job.get("title") or job["url"],
            -1 if busy else int(percent),
        )

    def _folder(self, job: dict) -> Path:
        return self._temp / job["id"]

    def _sweep(self) -> None:
        """Delete every temporary song that no job is waiting for."""
        with self._lock:
            needed = {
                job["id"] for job in self._jobs if job["status"] in ACTIVE or job.get("temp")
            }
        if not self._temp.is_dir():
            return
        for folder in self._temp.iterdir():
            if folder.name not in needed:
                shutil.rmtree(folder, ignore_errors=True)

    def _load(self) -> None:
        super()._load()
        stored = config.read_json(config.state_path(), {})
        known = {
            str(job.get("id")): job
            for job in (stored.get("jobs") if isinstance(stored, dict) else None) or []
            if isinstance(job, dict)
        }
        for job in self._jobs:
            saved = known.get(job["id"], {})
            job["place"] = str(saved.get("place") or "")
            temp = str(saved.get("temp") or "")
            job["temp"] = temp if temp and os.path.isfile(temp) else ""


def _reason(exc: Exception) -> str:
    """The readable half of an Android exception."""
    text = str(exc).strip()
    if "ENOSPC" in text or "No space left" in text:
        return t("job.no_space")
    if "Permission" in text or "SecurityException" in type(exc).__name__:
        return t("job.folder_lost")
    return text.splitlines()[0][:200] if text else type(exc).__name__
