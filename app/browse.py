"""The engine behind the built-in browser: search, suggestions and links.

The window has a page that works like a tiny browser for one site: you type,
YouTube answers, you pick a song. Nothing here renders anything — it only turns
a few words (or a pasted address) into a tidy list of items the page can draw.

Two roads lead to YouTube, in this order:

* its own JSON endpoints, the ones its web player calls (fast: about half a
  second once the connection is warm), used for searching and for suggestions;
* yt-dlp, slower but unbeatable at reading a playlist or a channel, and the
  fallback whenever the first road is closed.

Everything is cached in memory for a few minutes, so going back to a search you
have just run is instant, and nothing is ever written to disk about it.
"""

from __future__ import annotations

import json
import re
import threading
import time
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import parse_qs, urlparse

import requests

from . import config
from .i18n import t

# YouTube answers its own web player; it must believe it is talking to one.
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
WEB_CLIENT = {"clientName": "WEB", "clientVersion": "2.20260401.00.00"}
MUSIC_CLIENT = {"clientName": "WEB_REMIX", "clientVersion": "1.20260401.01.00"}
# The "Videos" filter of YouTube's own search: no channels, no playlist cards.
VIDEOS_ONLY = "EgIQAfABAQ%3D%3D"
TIMEOUT = (6, 20)

MODES = ("video", "music")
MAX_RESULTS = 24
MAX_PLAYLIST = 50
CACHE_TTL = 5 * 60
CACHE_MAX = 40

MAX_SHORTCUTS = 24
MAX_RECENT = 12

_VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_YOUTUBE_HOST = re.compile(r"^(?:www\.|m\.|music\.|)youtube\.com$|^youtu\.be$", re.IGNORECASE)

_session: requests.Session | None = None
_session_lock = threading.Lock()
_cache: dict[str, tuple[float, Any]] = {}
_cache_lock = threading.Lock()
_store_lock = threading.RLock()


# ------------------------------------------------------------------ plumbing


def _http() -> requests.Session:
    """One session for the whole app: the TLS handshake is paid once."""
    global _session
    with _session_lock:
        if _session is None:
            session = requests.Session()
            session.headers.update({
                "User-Agent": UA,
                "Accept-Language": "en-US,en;q=0.9",
            })
            _session = session
        return _session


def _cached(key: str):
    with _cache_lock:
        entry = _cache.get(key)
    if not entry:
        return None
    stamped, value = entry
    if time.time() - stamped > CACHE_TTL:
        with _cache_lock:
            _cache.pop(key, None)
        return None
    return value


def _remember(key: str, value) -> None:
    with _cache_lock:
        _cache[key] = (time.time(), value)
        if len(_cache) > CACHE_MAX:
            for old in sorted(_cache, key=lambda name: _cache[name][0])[: len(_cache) - CACHE_MAX]:
                _cache.pop(old, None)


def _locale() -> tuple[str, str]:
    """YouTube wants a language and a country; the app only knows the first."""
    language = config.load_settings().get("language") or "en"
    return str(language)[:2], {"it": "IT", "es": "ES"}.get(language, "US")


def _innertube(host: str, client: dict, endpoint: str, payload: dict) -> dict:
    language, country = _locale()
    body = {
        "context": {"client": {**client, "hl": language, "gl": country}},
        **payload,
    }
    response = _http().post(
        f"https://{host}/youtubei/v1/{endpoint}?prettyPrint=false",
        json=body,
        headers={
            "Content-Type": "application/json",
            "Origin": f"https://{host}",
            "Referer": f"https://{host}/",
            "X-YouTube-Client-Name": "1" if client is WEB_CLIENT else "67",
            "X-YouTube-Client-Version": client["clientVersion"],
        },
        timeout=TIMEOUT,
    )
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict):
        raise ValueError(t("browse.unreadable"))
    return data


def _walk(node, key: str) -> Iterator[Any]:
    """Every value stored under `key`, however deep YouTube buried it."""
    if isinstance(node, dict):
        for name, value in node.items():
            if name == key:
                yield value
            else:
                yield from _walk(value, key)
    elif isinstance(node, list):
        for value in node:
            yield from _walk(value, key)


def _text(node) -> str:
    """YouTube writes text as {simpleText} or {runs: [{text}, …]}."""
    if not isinstance(node, dict):
        return ""
    if isinstance(node.get("simpleText"), str):
        return node["simpleText"]
    runs = node.get("runs")
    if isinstance(runs, list):
        return "".join(str(run.get("text") or "") for run in runs if isinstance(run, dict))
    return ""


def _seconds(label: str) -> int:
    """"4:02" and "1:11:15" in, seconds out."""
    parts = [part for part in str(label or "").strip().split(":") if part.isdigit()]
    if not parts or len(parts) > 3:
        return 0
    total = 0
    for part in parts:
        total = total * 60 + int(part)
    return total


def _clock(seconds: int) -> str:
    seconds = max(0, int(seconds or 0))
    if not seconds:
        return ""
    hours, rest = divmod(seconds, 3600)
    minutes, secs = divmod(rest, 60)
    return f"{hours}:{minutes:02d}:{secs:02d}" if hours else f"{minutes}:{secs:02d}"


def _thumb(video_id: str) -> str:
    """One small, predictable picture per video instead of YouTube's tagged URLs."""
    return f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg" if video_id else ""


def _watch(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={video_id}" if video_id else ""


def _item(video_id: str, *, title: str, channel: str = "", duration: int = 0,
          views: str = "", published: str = "", kind: str = "video",
          live: bool = False) -> dict | None:
    if not _VIDEO_ID.match(str(video_id or "")) or not str(title or "").strip():
        return None
    return {
        "id": video_id,
        "url": _watch(video_id),
        "title": str(title).strip(),
        "channel": str(channel or "").strip(),
        "duration": int(duration or 0),
        "duration_text": _clock(duration),
        "views": str(views or "").strip(),
        "published": str(published or "").strip(),
        "thumb": _thumb(video_id),
        "kind": kind,
        "live": bool(live),
    }


def _unique(items: list[dict], limit: int = MAX_RESULTS) -> list[dict]:
    seen: set[str] = set()
    out: list[dict] = []
    for item in items:
        if not item or item["id"] in seen:
            continue
        seen.add(item["id"])
        out.append(item)
        if len(out) >= limit:
            break
    return out


# ------------------------------------------------------------------ suggestions


def suggest(query: str) -> list[str]:
    """What YouTube's own search box would offer. Never raises: it is a hint."""
    text = str(query or "").strip()
    if len(text) < 2:
        return []
    key = f"suggest:{_locale()[0]}:{text.lower()}"
    cached = _cached(key)
    if cached is not None:
        return cached

    language = _locale()[0]
    try:
        response = _http().get(
            "https://suggestqueries-clients6.youtube.com/complete/search",
            params={"client": "youtube", "ds": "yt", "hl": language, "q": text},
            timeout=(4, 8),
        )
        response.raise_for_status()
        # The answer is JSONP: window.google.ac.h([…]).
        body = response.text
        start, end = body.find("("), body.rfind(")")
        payload = json.loads(body[start + 1 : end]) if 0 <= start < end else []
        raw = payload[1] if isinstance(payload, list) and len(payload) > 1 else []
        words = [
            str(entry[0]).strip()
            for entry in raw
            if isinstance(entry, list) and entry and isinstance(entry[0], str)
        ]
    except Exception:
        return []

    out = [word for word in dict.fromkeys(words) if word.lower() != text.lower()][:8]
    _remember(key, out)
    return out


# ------------------------------------------------------------------ searching


def search(query: str, mode: str = "video") -> dict:
    """Songs for a few words, from YouTube or from YouTube Music."""
    text = str(query or "").strip()
    if not text:
        raise ValueError(t("browse.query_missing"))
    mode = mode if mode in MODES else "video"

    key = f"search:{mode}:{_locale()[0]}:{text.lower()}"
    cached = _cached(key)
    if cached is not None:
        return cached

    items: list[dict] = []
    try:
        items = _search_music(text) if mode == "music" else _search_video(text)
    except Exception:
        items = []
    if not items:
        items = _search_ytdlp(text, mode)
    if not items:
        raise ValueError(t("browse.no_results"))

    result = {"title": text, "mode": mode, "kind": "search", "items": items}
    _remember(key, result)
    return result


def _search_video(query: str) -> list[dict]:
    data = _innertube("www.youtube.com", WEB_CLIENT, "search",
                      {"query": query, "params": VIDEOS_ONLY})
    items = []
    for raw in _walk(data, "videoRenderer"):
        if not isinstance(raw, dict):
            continue
        badges = " ".join(
            str(badge.get("metadataBadgeRenderer", {}).get("style") or "")
            for badge in raw.get("badges") or []
            if isinstance(badge, dict)
        )
        length = _text(raw.get("lengthText"))
        items.append(_item(
            str(raw.get("videoId") or ""),
            title=_text(raw.get("title")),
            channel=_text(raw.get("ownerText")) or _text(raw.get("longBylineText")),
            duration=_seconds(length),
            views=_text(raw.get("shortViewCountText")) or _text(raw.get("viewCountText")),
            published=_text(raw.get("publishedTimeText")),
            live="LIVE_NOW" in badges or not length,
        ))
    return _unique(items)


def _search_music(query: str) -> list[dict]:
    data = _innertube("music.youtube.com", MUSIC_CLIENT, "search", {"query": query})
    items = []
    for raw in _walk(data, "musicResponsiveListItemRenderer"):
        if not isinstance(raw, dict):
            continue
        item = _music_row(raw)
        if item:
            items.append(item)
    return _unique(items)


def _music_row(raw: dict) -> dict | None:
    """One line of a YouTube Music list: title, then "artist • views • 3:58"."""
    video_id = next(
        (
            str(endpoint.get("videoId") or "")
            for endpoint in _walk(raw, "watchEndpoint")
            if isinstance(endpoint, dict) and endpoint.get("videoId")
        ),
        "",
    )
    columns = [
        _text(column.get("musicResponsiveListItemFlexColumnRenderer", {}).get("text"))
        for column in raw.get("flexColumns") or []
        if isinstance(column, dict)
    ]
    if not columns:
        return None
    pieces = [piece.strip() for piece in str(columns[1] if len(columns) > 1 else "").split("•")]
    duration = next((_seconds(piece) for piece in reversed(pieces) if _seconds(piece)), 0)
    views = next((piece for piece in pieces if "view" in piece.lower() or piece.endswith("riproduzioni")), "")
    return _item(
        video_id,
        title=columns[0],
        channel=pieces[0] if pieces else "",
        duration=duration,
        views=views,
        kind="song",
    )


def _search_ytdlp(query: str, mode: str) -> list[dict]:
    """The slow, sturdy road: yt-dlp reads the search page itself."""
    target = (
        f"https://music.youtube.com/search?q={requests.utils.quote(query)}"
        if mode == "music"
        else f"ytsearch{MAX_RESULTS}:{query}"
    )
    entries = _flat(target).get("entries") or []
    items = [
        _item(
            _video_id(str(entry.get("url") or "")) or str(entry.get("id") or ""),
            title=str(entry.get("title") or ""),
            channel=str(entry.get("channel") or entry.get("uploader") or ""),
            duration=int(entry.get("duration") or 0),
            views=_views(entry.get("view_count")),
            kind="song" if mode == "music" else "video",
        )
        for entry in entries
        if isinstance(entry, dict)
    ]
    return _unique(items)


def _views(count) -> str:
    try:
        number = int(count or 0)
    except (TypeError, ValueError):
        return ""
    if number <= 0:
        return ""
    for limit, suffix in ((1_000_000_000, "B"), (1_000_000, "M"), (1_000, "K")):
        if number >= limit:
            short = number / limit
            return f"{short:.1f}".rstrip("0").rstrip(".") + suffix
    return str(number)


# ------------------------------------------------------------------ addresses


def _video_id(url: str) -> str:
    """The eleven characters YouTube calls a video, wherever they hide."""
    try:
        parsed = urlparse(str(url or "").strip())
    except ValueError:
        return ""
    if not _YOUTUBE_HOST.match(parsed.netloc or ""):
        return ""
    if (parsed.netloc or "").lower() == "youtu.be":
        candidate = (parsed.path or "/").lstrip("/").split("/")[0]
        return candidate if _VIDEO_ID.match(candidate) else ""
    query = parse_qs(parsed.query or "")
    candidate = (query.get("v") or [""])[0]
    if _VIDEO_ID.match(candidate):
        return candidate
    pieces = [piece for piece in (parsed.path or "").split("/") if piece]
    if len(pieces) >= 2 and pieces[0] in ("shorts", "live", "embed", "v", "clip"):
        return pieces[1] if _VIDEO_ID.match(pieces[1]) else ""
    return ""


def _list_id(url: str) -> str:
    try:
        parsed = urlparse(str(url or "").strip())
    except ValueError:
        return ""
    if not _YOUTUBE_HOST.match(parsed.netloc or ""):
        return ""
    candidate = (parse_qs(parsed.query or "").get("list") or [""])[0]
    return candidate if re.match(r"^[A-Za-z0-9_-]{10,60}$", candidate) else ""


def looks_like_address(text: str) -> bool:
    """Did the user paste a link, or type a few words? One glance is enough."""
    text = str(text or "").strip()
    if " " in text or not text:
        return False
    return bool(re.match(
        r"^(?:https?://)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)/", text, re.I,
    ))


def _normalize(url: str) -> str:
    url = str(url or "").strip()
    if url and not re.match(r"^https?://", url, re.IGNORECASE):
        url = "https://" + url.lstrip("/")
    return url


def open_address(url: str) -> dict:
    """A pasted address in, something to show out: one song, or a whole list."""
    address = _normalize(url)
    if not address:
        raise ValueError(t("browse.address_missing"))

    video_id = _video_id(address)
    list_id = _list_id(address)
    # A link that carries both (watch?v=…&list=…) is a song first: that is what
    # the user was looking at when they copied it.
    if video_id:
        return _one(video_id)
    if list_id or re.search(r"/(?:playlist|channel|@|c/|user/)", address, re.IGNORECASE):
        return _collection(address)
    if not _YOUTUBE_HOST.match(urlparse(address).netloc or ""):
        raise ValueError(t("browse.not_youtube"))
    raise ValueError(t("browse.address_unknown"))


def _one(video_id: str) -> dict:
    """Title, channel and picture for a single video, from YouTube's oEmbed."""
    key = f"one:{video_id}"
    cached = _cached(key)
    if cached is not None:
        return cached

    title, channel = "", ""
    try:
        response = _http().get(
            "https://www.youtube.com/oembed",
            params={"url": _watch(video_id), "format": "json"},
            timeout=(5, 10),
        )
        if response.ok:
            payload = response.json()
            title = str(payload.get("title") or "")
            channel = str(payload.get("author_name") or "")
    except Exception:
        pass

    item = _item(video_id, title=title or _watch(video_id), channel=channel)
    if item is None:
        raise ValueError(t("browse.not_youtube"))
    result = {"title": item["title"], "mode": "video", "kind": "video", "items": [item]}
    _remember(key, result)
    return result


def _collection(address: str) -> dict:
    """A playlist, a mix or a channel, read by yt-dlp without touching a video."""
    key = f"list:{address}"
    cached = _cached(key)
    if cached is not None:
        return cached

    info = _flat(address)
    items = _unique([
        _item(
            _video_id(str(entry.get("url") or "")) or str(entry.get("id") or ""),
            title=str(entry.get("title") or ""),
            channel=str(entry.get("channel") or entry.get("uploader") or ""),
            duration=int(entry.get("duration") or 0),
            views=_views(entry.get("view_count")),
        )
        for entry in (info.get("entries") or [])
        if isinstance(entry, dict)
    ], limit=MAX_PLAYLIST)
    if not items:
        raise ValueError(t("browse.list_empty"))

    result = {
        "title": str(info.get("title") or "").strip() or t("browse.list"),
        "channel": str(info.get("channel") or info.get("uploader") or "").strip(),
        "mode": "video",
        "kind": "list",
        "items": items,
    }
    _remember(key, result)
    return result


def _flat(target: str) -> dict:
    """yt-dlp, asked for names and nothing else: no video is ever touched."""
    import yt_dlp

    options = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "extract_flat": "in_playlist",
        "skip_download": True,
        "playlist_items": f"1:{MAX_PLAYLIST}",
        "socket_timeout": 20,
        "ignoreerrors": True,
    }
    cookies = config.cookies_path()
    if cookies:
        options["cookiefile"] = str(cookies)
    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(target, download=False)
    except Exception as exc:
        from .downloader import clean_error

        raise ValueError(clean_error(exc)) from exc
    if not isinstance(info, dict):
        raise ValueError(t("browse.unreadable"))
    return info


# ------------------------------------------------------- the start page's tiles

# Opera calls them Speed Dials. They are the one thing the browser page keeps on
# disk: three to begin with, then whatever the user pins.
# "Top songs" is YouTube's own auto-generated chart playlist; like a browser's
# factory shortcuts it can be renamed or thrown away.
CHART_PLAYLIST = "https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI"

DEFAULT_SHORTCUTS = [
    {"id": "yt", "label": "YouTube", "mode": "video", "query": "", "url": "", "glyph": "youtube"},
    {"id": "ytm", "label": "YouTube Music", "mode": "music", "query": "", "url": "", "glyph": "music"},
    {"id": "charts", "label": "Top songs", "mode": "video", "query": "",
     "url": CHART_PLAYLIST, "glyph": "charts"},
]


def _store_path() -> Path:
    return config.data_dir() / "browser.json"


def _read_store() -> dict:
    stored = config.read_json(_store_path(), None)
    if not isinstance(stored, dict):
        return {"shortcuts": [dict(tile) for tile in DEFAULT_SHORTCUTS], "recent": []}
    shortcuts = [tile for tile in (stored.get("shortcuts") or []) if isinstance(tile, dict)]
    recent = [row for row in (stored.get("recent") or []) if isinstance(row, dict)]
    return {"shortcuts": shortcuts, "recent": recent}


def _write_store(store: dict) -> dict:
    try:
        config.write_json(_store_path(), store)
    except OSError:
        pass  # a read-only profile still gets the tiles for this session
    return store


def start_page() -> dict:
    with _store_lock:
        return _read_store()


def _clean_tile(data: dict, previous: dict | None = None) -> dict:
    base = dict(previous or {})
    label = str(data.get("label", base.get("label", "")) or "").strip()[:40]
    query = str(data.get("query", base.get("query", "")) or "").strip()[:200]
    url = str(data.get("url", base.get("url", "")) or "").strip()[:500]
    mode = str(data.get("mode", base.get("mode", "video")) or "video")

    if url and looks_like_address(url):
        url = _normalize(url)
        query = ""
    elif query:
        url = ""
    elif looks_like_address(label):
        url, query = _normalize(label), ""
    else:
        query, url = label, ""

    if not label:
        label = query or _pretty(url)
    # A tile with no name and nowhere to go would be a hole in the grid.
    if not label or not (query or url or base.get("glyph") in ("youtube", "music")):
        raise ValueError(t("browse.tile_empty"))

    return {
        "id": base.get("id") or f"{int(time.time() * 1000):x}",
        "label": label,
        "query": query,
        "url": url,
        "mode": mode if mode in MODES else "video",
        "glyph": base.get("glyph") or ("link" if url else "search"),
    }


def _pretty(url: str) -> str:
    """"youtube.com/playlist?list=…" reads better on a tile than the whole thing."""
    address = str(url or "").replace("https://", "").replace("http://", "").replace("www.", "")
    return address[:40]


def add_shortcut(data: dict) -> dict:
    with _store_lock:
        store = _read_store()
        if len(store["shortcuts"]) >= MAX_SHORTCUTS:
            raise ValueError(t("browse.tiles_full", max=MAX_SHORTCUTS))
        store["shortcuts"].append(_clean_tile(data))
        return _write_store(store)


def update_shortcut(tile_id: str, data: dict) -> dict:
    tile_id = str(tile_id or "").strip()
    with _store_lock:
        store = _read_store()
        for index, tile in enumerate(store["shortcuts"]):
            if tile.get("id") == tile_id:
                store["shortcuts"][index] = _clean_tile(data, tile)
                return _write_store(store)
    raise KeyError(t("browse.tile_not_found"))


def delete_shortcut(tile_id: str) -> dict:
    tile_id = str(tile_id or "").strip()
    with _store_lock:
        store = _read_store()
        store["shortcuts"] = [tile for tile in store["shortcuts"] if tile.get("id") != tile_id]
        return _write_store(store)


def order_shortcuts(ids: list) -> dict:
    """Reorder after a drag: the tiles named first, anything new kept at the end."""
    wanted = [str(value) for value in ids or []]
    with _store_lock:
        store = _read_store()
        by_id = {tile.get("id"): tile for tile in store["shortcuts"]}
        ordered = [by_id.pop(name) for name in wanted if name in by_id]
        store["shortcuts"] = ordered + list(by_id.values())
        return _write_store(store)


def remember(kind: str, text: str, mode: str = "video") -> dict:
    """The browser's history: the last few searches and addresses, newest first."""
    text = str(text or "").strip()[:200]
    if not text:
        return start_page()
    kind = "url" if kind == "url" else "query"
    with _store_lock:
        store = _read_store()
        rows = [
            row for row in store["recent"]
            if str(row.get("text") or "").lower() != text.lower()
        ]
        rows.insert(0, {
            "kind": kind,
            "text": text,
            "mode": mode if mode in MODES else "video",
            "at": time.time(),
        })
        store["recent"] = rows[:MAX_RECENT]
        return _write_store(store)


def forget_recent() -> dict:
    with _store_lock:
        store = _read_store()
        store["recent"] = []
        return _write_store(store)
