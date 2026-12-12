"""Start the desktop server inside the Android app. Called once, from Engine.kt."""

from __future__ import annotations

import os
import threading
from pathlib import Path


def start(files_dir: str, cache_dir: str, native_dir: str, secret: str) -> str:
    """Start everything and return the address the WebView must open."""
    data = Path(files_dir) / "vibedrop"
    data.mkdir(parents=True, exist_ok=True)

    # Read by the shared code as it is imported, so they come before any import.
    os.environ["MUSIC_EXTRACTOR_HOME"] = str(data)
    os.environ["MUSIC_EXTRACTOR_FFMPEG"] = str(Path(native_dir) / "libffmpeg.so")

    from . import strings
    from .settings import register

    register()
    strings.register()

    from app import downloader, release, updates
    from app.server import create_server
    from app.server import start as start_server

    from .jobs import AndroidJobManager
    from .phone import Phone
    from .web import handler

    # Android file names are limited to 255 bytes, not characters.
    downloader.OUTPUT_TEMPLATE = "%(title).180B.%(ext)s"

    phone = Phone()
    manager = AndroidJobManager(phone, Path(cache_dir) / "songs")
    server = create_server(manager, handler=handler(phone, secret))
    url = start_server(server)

    # Importing yt-dlp takes a moment on a phone, and so does asking PyPI and
    # GitHub: do it all in the background, so the window opens at once.
    for name, check in (("ytdlp-check", updates.info), ("release-check", release.info)):
        threading.Thread(
            target=check, kwargs={"allow_network": True}, name=name, daemon=True
        ).start()
    return url
