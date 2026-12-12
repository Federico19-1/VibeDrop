"""The desktop's local server, locked to this app and taught the phone's routes."""

from __future__ import annotations

import hmac
from http.cookies import CookieError, SimpleCookie

from app import config
from app.i18n import t
from app.server import Handler, _job_or_fail

from . import settings as phone_settings

COOKIE = "vibedrop"


def handler(phone, secret: str) -> type:
    """A request handler bound to this phone and to the secret of this launch."""
    return type("BoundHandler", (AndroidHandler,), {"phone": phone, "secret": secret})


class AndroidHandler(Handler):
    phone = None
    secret = ""

    # On a phone every installed app can open 127.0.0.1, and /api/state contains the
    # Telegram token. Engine.kt gives its own WebView a cookie with a random secret;
    # whoever does not have it gets nothing.
    def _allowed(self) -> bool:
        try:
            cookie = SimpleCookie(self.headers.get("Cookie") or "").get(COOKIE)
        except CookieError:
            cookie = None
        sent = cookie.value if cookie else ""
        if self.secret and hmac.compare_digest(sent.encode(), self.secret.encode()):
            return True
        self.close_connection = True  # the body, if any, was not read
        self._error("forbidden", 403)
        return False

    def do_GET(self):
        if self._allowed():
            super().do_GET()

    def do_POST(self):
        if self._allowed():
            super().do_POST()

    def _state(self) -> dict:
        state = super()._state()
        if state["ytdlp"].get("source") == "installed":
            state["ytdlp"]["source"] = "bundled"
        state["cookies"] = config.cookies_path() is not None
        return state

    def _post(self, path: str, data: dict):
        phone = self.phone

        if path == "/api/settings":
            self._check_destination(data)
            return super()._post(path, data)

        if path == "/api/jobs/reveal":
            _job_or_fail(self.server.manager, data)
            return self._open_folder()

        if path == "/api/folder/open":
            return self._open_folder()

        if path == "/api/jobs/play":
            job = _job_or_fail(self.server.manager, data)
            if not job.get("file") or not phone.song_exists(job["file"]):
                raise FileNotFoundError(t("file.not_found"))
            if not phone.play(job["file"]):
                raise ValueError(t("play.no_app"))
            return self._json({"ok": True, "opened": True})

        if path == "/api/folder/choose":
            # The answer arrives later, through settings.set_folder().
            phone.pick_folder()
            return self._json({"ok": True})

        if path == "/api/folder/reset":
            phone_settings.set_folder("", "")
            return self._json({"settings": config.load_settings()})

        if path == "/api/cookies/choose":
            phone.pick_cookies()
            return self._json({"ok": True})

        if path == "/api/cookies/remove":
            phone_settings.remove_cookies()
            return self._json({"cookies": False})

        if path == "/api/clipboard/read":
            return self._json({"text": phone.read_clipboard()})

        if path == "/api/clipboard/write":
            text = str(data.get("text") or "")
            if not text:
                raise ValueError(t("clipboard.empty"))
            phone.write_clipboard(text)
            return self._json({"ok": True})

        return super()._post(path, data)

    def _open_link(self, url: str) -> bool:
        return self.phone.open_web(url)

    def _open_folder(self):
        if not self.phone.open_folder(config.load_settings()["output_uri"]):
            raise ValueError(t("folder.no_app"))
        return self._json({"ok": True})

    def _check_destination(self, data: dict) -> None:
        """Refuse the one combination where a downloaded song has nowhere to go."""
        if not {"save_local", "token", "chat_id"} & data.keys():
            return
        current = config.load_settings()
        keep = data.get("save_local", current["save_local"])
        wanted = {key: str(data.get(key, current[key]) or "").strip() for key in ("token", "chat_id")}
        if not keep and not phone_settings.telegram_ready(wanted):
            raise ValueError(t("settings.telegram_needed"))
