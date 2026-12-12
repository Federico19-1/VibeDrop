"""The bridge to Android: one thin Python face for Bridge.kt."""

from __future__ import annotations

from java import jclass


class Phone:
    def __init__(self) -> None:
        self._bridge = jclass("io.github.federico19_1.vibedrop.Bridge")

    # files -----------------------------------------------------------------

    def save_song(self, path: str, name: str, folder_uri: str) -> str:
        """Copy a finished MP3 out of the app, to where the user can see it."""
        return str(self._bridge.saveSong(path, name, folder_uri or ""))

    def fetch_song(self, uri: str, path: str) -> bool:
        """Copy a saved song back into the app, to send it again. False: it is gone."""
        return bool(self._bridge.fetchSong(uri, path))

    def song_exists(self, uri: str) -> bool:
        return bool(self._bridge.songExists(uri))

    def play(self, uri: str) -> bool:
        return bool(self._bridge.play(uri))

    def open_folder(self, folder_uri: str) -> bool:
        return bool(self._bridge.openFolder(folder_uri or ""))

    def open_web(self, url: str) -> bool:
        return bool(self._bridge.openWeb(url))

    def pick_folder(self) -> None:
        self._bridge.pickFolder()

    def pick_cookies(self) -> None:
        self._bridge.pickCookies()

    # clipboard -------------------------------------------------------------

    def read_clipboard(self) -> str:
        return str(self._bridge.readClipboard() or "")

    def write_clipboard(self, text: str) -> None:
        self._bridge.writeClipboard(text)

    # background work -------------------------------------------------------

    def work_started(self, title: str) -> None:
        self._bridge.workStarted(title)

    def work_progress(self, title: str, text: str, percent: int) -> None:
        """percent below zero means there is no number to show."""
        self._bridge.workProgress(title, text, percent)

    def work_finished(self) -> None:
        self._bridge.workFinished()
