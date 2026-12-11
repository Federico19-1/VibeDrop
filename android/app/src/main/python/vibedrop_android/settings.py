"""The settings only the phone has, and where songs go by default."""

from __future__ import annotations

from app import config

# Shown to the user, not a path the code opens: files reach the Music folder
# through Android's media library.
DEFAULT_FOLDER = "Music/VibeDrop"


def _flag(value) -> bool:
    if isinstance(value, str):
        return value.strip().lower() in ("1", "true", "yes", "on")
    return bool(value)


def register() -> None:
    config.default_output_dir = lambda: DEFAULT_FOLDER
    config.EXTRA_SETTINGS.update(
        # Off: songs only go to Telegram, nothing is kept on the phone.
        save_local=(True, _flag),
        # The folder picked by the user, as an Android address. Empty: Music/VibeDrop.
        output_uri=("", lambda value: str(value or "").strip()),
    )


def telegram_ready(settings: dict) -> bool:
    return bool(settings.get("token") and settings.get("chat_id"))


def set_folder(uri: str, label: str) -> None:
    """Called from MainActivity.kt when the user has chosen a folder."""
    config.save_settings({"output_uri": uri, "output_dir": label or DEFAULT_FOLDER})


def import_cookies(text: str) -> str:
    """Called from MainActivity.kt with the chosen file. Returns the words to show."""
    from app.i18n import t

    lines = [line for line in str(text or "").splitlines() if line.strip()]
    looks_right = any(
        line.lower().startswith(("# netscape http cookie file", "# http cookie file"))
        or (line.count("\t") >= 6)
        for line in lines
    )
    if not looks_right:
        return t("cookies.invalid")
    (config.data_dir() / "cookies.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return t("cookies.imported")


def remove_cookies() -> None:
    (config.data_dir() / "cookies.txt").unlink(missing_ok=True)
