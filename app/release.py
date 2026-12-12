"""Does this copy of VibeDrop know it is old?

yt-dlp updates itself from inside the app (see updates.py). VibeDrop itself
cannot: the Windows file is a single .exe and Android installs only a signed
APK. So the app does the next best thing — it asks GitHub which release is the
latest, compares it with its own version, and when it is behind it says so and
offers to open the download page, where both the executable and the two APKs
sit side by side.

The check runs in a background thread at start-up, is cached for half a day and
never, under any circumstances, stops the app from working.
"""

from __future__ import annotations

import re
import time

import requests

from . import __version__, config
from .i18n import t

OWNER = "Federico19-1"
REPO = "VibeDrop"
REPO_URL = f"https://github.com/{OWNER}/{REPO}"
RELEASES_URL = f"{REPO_URL}/releases/latest"
API = f"https://api.github.com/repos/{OWNER}/{REPO}/releases/latest"

CHECK_EVERY = 12 * 3600
RETRY_AFTER = 30 * 60
TIMEOUT = (6, 20)


def _cache_path():
    return config.data_dir() / "release.json"


def _read_cache() -> dict:
    cached = config.read_json(_cache_path(), {})
    return cached if isinstance(cached, dict) else {}


def _key(version: str) -> tuple[int, ...]:
    """"1.10.0" sorts after "1.9.3", the way a reader expects."""
    parts = re.findall(r"\d+", str(version or ""))
    return tuple(int(part) for part in parts[:4]) or (0,)


def newer(candidate: str, current: str) -> bool:
    return bool(candidate) and _key(candidate) > _key(current)


def _version_of(tag: str, name: str) -> str:
    """"v1.3.0", "1.3.0" or "VibeDrop 1.3.0" all mean the same thing."""
    for text in (tag, name):
        found = re.search(r"\d+(?:\.\d+)+", str(text or ""))
        if found:
            return found.group(0)
    return ""


def info(*, allow_network: bool = False) -> dict:
    """What the window shows. Reads the cache; only asks GitHub when told to."""
    cached = _read_cache()
    if allow_network and _due(cached):
        cached = refresh()

    latest = str(cached.get("latest") or "")
    return {
        "version": __version__,
        "latest": latest,
        "outdated": newer(latest, __version__),
        "url": str(cached.get("url") or RELEASES_URL),
        "page": RELEASES_URL,
        "repo": REPO_URL,
        "checked_at": float(cached.get("checked_at") or 0),
        "error": _error_text(cached),
    }


def _error_text(cached: dict) -> str:
    key = str(cached.get("error_key") or "")
    return t(key, error=str(cached.get("error_detail") or "")) if key else ""


def _due(cached: dict) -> bool:
    last = float(cached.get("checked_at") or 0)
    wait = RETRY_AFTER if _error_text(cached) else CHECK_EVERY
    return time.time() - last >= wait


def refresh() -> dict:
    """Ask GitHub for the latest release. Never raises."""
    latest, url, error_key, error_detail = "", "", "", ""
    try:
        response = requests.get(
            API,
            timeout=TIMEOUT,
            headers={
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": f"VibeDrop/{__version__}",
            },
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("unexpected answer")
        latest = _version_of(payload.get("tag_name"), payload.get("name"))
        url = str(payload.get("html_url") or "") or RELEASES_URL
        if not latest:
            error_key = "release.no_version"
    except Exception as exc:
        error_key, error_detail = _network_error(exc)

    cached = {
        "checked_at": time.time(),
        "latest": latest,
        "url": url,
        "error_key": error_key,
        "error_detail": error_detail,
    }
    try:
        config.write_json(_cache_path(), cached)
    except OSError:
        pass
    return cached


def _network_error(exc: Exception) -> tuple[str, str]:
    if isinstance(exc, requests.Timeout):
        return "release.timeout", ""
    if isinstance(exc, requests.RequestException):
        return "release.network", ""
    return "release.failed_detail", str(exc)


def openable(url: str) -> bool:
    """The only addresses the app will hand to the system browser."""
    address = str(url or "").strip()
    if not address.startswith("https://"):
        return False
    host = address[len("https://"):].split("/")[0].lower().split(":")[0]
    return host in {
        "github.com",
        "www.github.com",
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
    }
