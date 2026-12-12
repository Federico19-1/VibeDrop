<p align="center">
  <img src="assets/vibedrop.png" width="104" alt="VibeDrop logo">
</p>

<h1 align="center">VibeDrop</h1>

<p align="center">
  <b>YouTube to MP3, on your PC and on your Android phone.</b><br>
  Paste a link, get a clean MP3. Optionally delivered to your own Telegram chat.
</p>

<p align="center">
  <img alt="Version 1.3.0" src="https://img.shields.io/badge/version-1.3.0-5ab9fc?style=flat-square&labelColor=0a0d14">
  <img alt="Windows 10 | 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-5ab9fc?style=flat-square&logo=windows&logoColor=white&labelColor=0a0d14">
  <img alt="Android 10+" src="https://img.shields.io/badge/Android-10%2B-5ab9fc?style=flat-square&logo=android&logoColor=white&labelColor=0a0d14">
  <img alt="Python 3.11+" src="https://img.shields.io/badge/Python-3.11%2B-5ab9fc?style=flat-square&logo=python&logoColor=white&labelColor=0a0d14">
  <img alt="Powered by yt-dlp" src="https://img.shields.io/badge/powered%20by-yt--dlp-5ab9fc?style=flat-square&labelColor=0a0d14">
  <img alt="Languages: EN, IT, ES" src="https://img.shields.io/badge/UI-EN%20%7C%20IT%20%7C%20ES-5ab9fc?style=flat-square&labelColor=0a0d14">
</p>

<p align="center">
  <a href="#-download"><b>⬇️ Download</b></a> ·
  <a href="#-android-app"><b>Android</b></a> ·
  <a href="#-the-built-in-browser"><b>Browser</b></a> ·
  <a href="#-quick-start"><b>Quick start</b></a> ·
  <a href="#-send-to-telegram"><b>Telegram setup</b></a> ·
  <a href="docs/FAQ.md"><b>FAQ</b></a> ·
  <a href="docs/GUIDA.md"><b>🇮🇹 Guida</b></a>
</p>

<br>


<p align="center">
  <img src="docs/images/vibedrop2.png" width="860" alt="VibeDrop main window">
</p>

<br>

## ⬇️ Download

**Version 1.3.0** — the Android app is now released as an APK, next to the Windows
executable. Pick the one file you need:

| | File | For |
|---|---|---|
| 🪟 **Windows** | **[VibeDrop.exe](https://github.com/Federico19-1/VibeDrop/releases/download/v1.3.0/VibeDrop.exe)** | Windows 10 and 11, 64-bit. FFmpeg is inside; nothing to install. |
| 🤖 **Android** | **[VibeDrop.apk](https://github.com/Federico19-1/VibeDrop/releases/download/v1.3.0/VibeDrop.apk)** | Android 10+, **64-bit** (arm64-v8a, x86_64). Almost every phone made since 2018. |
| 🤖 **Android** | **[VibeDrop-32bit.apk](https://github.com/Federico19-1/VibeDrop/releases/download/v1.3.0/VibeDrop-32bit.apk)** | Android 10+, **32-bit** (armeabi-v7a). Only if the 64-bit one says *"app isn't compatible"*. |

All three sit together on the
[releases page](https://github.com/Federico19-1/VibeDrop/releases/latest).

> [!TIP]
> **Already have VibeDrop? Just install this over it.** On Windows, replace the old
> `VibeDrop.exe` with the new one. On Android, open the new APK and press **Update**:
> Android keeps the app's data because the APK is signed with the same key.
> Settings, Telegram token, notes and queue all survive — there is nothing to
> uninstall and nothing to set up again.
>
> VibeDrop also checks for itself: when a newer release appears on this page, a line
> at the top of the window offers to open it. Settings → **VibeDrop** shows the
> version you are running and checks on demand.

### What is new in 1.3.0

- **A browser inside the app.** A new **Browse** page searches YouTube and YouTube
  Music, opens pasted links and whole playlists, and drops any song straight into
  the queue — no switching to a web browser to copy a link.
- **It tells you when it is old.** VibeDrop asks GitHub once every twelve hours
  whether a newer release exists, and says so without ever downloading anything
  by itself.
- **The Android APK is published**, in a 64-bit and a 32-bit build.

## ✨ Why VibeDrop

Most "YouTube to MP3" sites are full of pop-ups, fake buttons and trackers.
VibeDrop is a small app — on your computer or on your phone — that does the one
job **on the device itself**: no website in the middle, no account, no ads.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎧 Paste, press, done</h3>
      Paste one link or fifty — videos, Shorts, <code>youtu.be</code>, live and YouTube Music links.
      A tidy queue downloads them one by one with live progress.
    </td>
    <td width="50%" valign="top">
      <h3>📱 Straight to your phone</h3>
      Connect your own Telegram bot once and every finished MP3 lands in your chat,
      ready to play. Finding the chat id is a single click.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🎚️ Quality you choose</h3>
      128, 192, 256 or 320 kbps MP3, converted by FFmpeg.
      Open the file or play it right from the queue.
    </td>
    <td width="50%" valign="top">
      <h3>📝 Notes built in</h3>
      Jot down the songs you want to grab later and tick them off as you go.
      Hide the panel if you don't need it.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔎 A browser of its own</h3>
      Search YouTube and YouTube Music from inside the app, with thumbnails and
      suggestions. Paste a link and it offers to go there; open a playlist and
      queue all of it at once.
    </td>
    <td width="50%" valign="top">
      <h3>⬆️ Tells you when it is old</h3>
      A quiet line appears when a newer release is on GitHub, and takes you to the
      download. Installing it over the old copy keeps everything you had.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔒 Local-first and private</h3>
      Settings, history and your bot token never leave your computer.
      The only servers involved are YouTube and, if you want, Telegram.
    </td>
    <td width="50%" valign="top">
      <h3>🔄 Stays working</h3>
      VibeDrop checks for new versions of yt-dlp and updates it with one click
      when YouTube changes something.
    </td>
  </tr>
</table>

Plus: **English, Italiano, Español** · light, dark and system themes · zoom
controls · a built-in guide · a layout that adapts from full screen down to a
small window.

## 🚀 Quick start

> **Never installed a program by hand?** Follow the illustrated
> [step-by-step guide (Italian)](docs/GUIDA.md): it assumes no prior experience.

1. **Download** [`VibeDrop.exe`](https://github.com/Federico19-1/VibeDrop/releases/download/v1.3.0/VibeDrop.exe)
   (or take it from the [table above](#-download)).
2. **Double-click** it. If Windows shows *"Windows protected your PC"*, click
   **More info → Run anyway** (only the first time).
3. **Paste** a YouTube link and press **Download** (or `Ctrl + Enter`).
   Your MP3 appears in `Music\VibeDrop`.

That is all. FFmpeg is already inside the file — there is nothing to install,
no Python, no setup.

## 🤖 Android app

The same VibeDrop, refitted for a phone: same queue, notes, guide, themes and
languages. The phone does all the work by itself; no PC is involved.

1. On the phone, **download**
   [`VibeDrop.apk`](https://github.com/Federico19-1/VibeDrop/releases/download/v1.3.0/VibeDrop.apk).
2. **Open** it. Android asks for permission to install apps from your browser:
   allow it, go back and press **Install** (only the first time).
3. Copy a link from YouTube, then in VibeDrop press **Paste** and **Download**.
   Your MP3 appears in `Music/VibeDrop`.

It needs **Android 10 or newer**.

**"App not installed as app isn't compatible with your phone"?** Your phone runs a
32-bit Android, even if its chip is 64-bit: some budget models do, the Galaxy A13
among them. Install
[`VibeDrop-32bit.apk`](https://github.com/Federico19-1/VibeDrop/releases/download/v1.3.0/VibeDrop-32bit.apk)
instead. To check beforehand, an app such as CPU-Z shows *32 bit* next to the
processor.

**Telegram only, no space used.** Turn off **Save on phone**, at the bottom of the
screen or in Settings. Each song is then converted in a temporary file, sent to
your bot and deleted from the phone as soon as Telegram has it. If Telegram cannot
be reached, the song waits until you press **Retry** or clear it from the queue.
Songs over 50 MB, the limit for Telegram bots, need **Save on phone** turned on.

## 🔎 The built-in browser

Press **Browse** (top of the window, the compass on the phone) and VibeDrop opens a
small browser of its own, pointed at YouTube. It exists so you never have to leave
the app to fetch a link.

- **Shortcut tiles** on the start page: YouTube, YouTube Music, a chart playlist,
  and as many of your own as you like. Add one with **+**, rename it from the three
  dots, drag it where you want it.
- **One bar that searches and opens.** Type a few words and YouTube's own
  suggestions appear; paste a link and a **Go to…** button offers to follow it. The
  button shows up by itself the moment a YouTube link lands on your clipboard.
- **Video or Music.** The switch at the top chooses between YouTube's results and
  YouTube Music's.
- **One tap to the queue.** The arrow beside a result queues it; the thumbnail
  plays it first if you want to be sure. A playlist or mix link opens the whole
  collection, and **Download all** queues it in one go.

Nothing is tracked and nothing is signed in to: the app asks YouTube the same
questions a browser asks, and keeps your shortcuts and recent searches in the same
local folder as the rest of your settings.

## 📲 Send to Telegram

Optional, about three minutes, done once.

| | Step |
|:-:|---|
| 1 | In Telegram, open **[@BotFather](https://t.me/BotFather)** (blue check mark) and send `/newbot`. |
| 2 | Pick a display name, then a username that ends in `bot` (e.g. `my_music_2026_bot`). |
| 3 | Copy the **token** BotFather replies with — it looks like `7012345678:AAH…`. |
| 4 | In VibeDrop open **Settings** and paste it into **Telegram bot token**. |
| 5 | Open **your new bot**, press **Start** and send it any message. |
| 6 | Back in VibeDrop press **Find chat id**, then **Test connection**, then **Save**. |

On Android the buttons have the same names, and steps 1 to 3 happen in the Telegram
app on the same phone.

The bot greets you with *"Connection works"*, and from then on every MP3 is
delivered automatically. Files over Telegram's 50 MB bot limit are kept on the
PC (or phone) and only their path is sent.

> [!CAUTION]
> Treat the bot token like a password. If it leaks, revoke it in BotFather
> (`/mybots` → your bot → **API Token** → **Revoke**) and paste the new one.

Stuck? The FAQ covers every error message and three ways to find your chat id:
🇬🇧 [English](docs/FAQ.md) · 🇮🇹 [Italiano](docs/FAQ.it.md) · 🇪🇸 [Español](docs/FAQ.es.md)

## 📚 Documentation

| | |
|---|---|
| 🇮🇹 **[Guida passo passo](docs/GUIDA.md)** | Installation and first use for complete beginners, Telegram bot included |
| ❓ **FAQ** — [English](docs/FAQ.md) · [Italiano](docs/FAQ.it.md) · [Español](docs/FAQ.es.md) | Troubleshooting, errors, Telegram, cookies, data and privacy |

## 🛠️ Run from source

Works on Windows, macOS and Linux. You need **Python 3.11+** and **FFmpeg**
(on your `PATH`, or `ffmpeg.exe` in a `bin/` folder next to the project).

```powershell
git clone https://github.com/Federico19-1/VibeDrop.git
cd VibeDrop
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt   # macOS/Linux: .venv/bin/python
.venv\Scripts\python run.py
```

The desktop window opens on its own. Without a system webview, the same interface
opens in your browser.

| Command | What it does |
|---|---|
| `python run.py` | Starts the app in its own window |
| `python run.py --serve` | Starts only the local server and prints its URL |
| `python run.py --port 9000` | Uses a different local port (default `8756`) |

### Build the Windows executable

```powershell
.venv\Scripts\python -m pip install pyinstaller
.venv\Scripts\python build.py
```

The result is a single file, `dist\VibeDrop.exe`. Put `ffmpeg.exe` in `bin\` before
building to bundle it inside the executable.
To regenerate the app icon after editing the mark, run `python assets/make_icon.py`.

### Build the Android app

The app in `android/` packs the desktop's own `app/` and `ui/` folders, so a change
there reaches both versions. You need the Android SDK (it comes with
[Android Studio](https://developer.android.com/studio)), Python 3.14 and 3.11 (the
32-bit APK runs Python 3.11, the newest Chaquopy offers for 32-bit phones) and, for
FFmpeg, Linux or WSL.

```powershell
wsl -- bash android/native/build-ffmpeg.sh   # once: builds FFmpeg for Android
cd android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat apk                            # dist\VibeDrop.apk and dist\VibeDrop-32bit.apk
```

To sign the APK, put a keystore and a `signing.properties` file (`storeFile`,
`storePassword`, `keyAlias`, `keyPassword`) in `android/signing/`, which Git ignores.
Android installs an update only if it is signed with the same key as the version
already on the phone, so keep a backup of that folder.

## 🗂️ Project structure

```
VibeDrop/
├── run.py              # entry point
├── build.py            # one-file Windows build (PyInstaller)
├── app/                # local server and download pipeline
│   ├── main.py         #   window + server startup
│   ├── server.py       #   JSON API and static files
│   ├── jobs.py         #   download queue
│   ├── downloader.py   #   yt-dlp + FFmpeg → MP3
│   ├── browse.py       #   search, suggestions and links for the built-in browser
│   ├── telegram.py     #   delivery to your bot
│   ├── updates.py      #   yt-dlp update checks
│   ├── release.py      #   "is this copy of VibeDrop old?"
│   ├── notes.py        #   notes panel storage
│   └── config.py       #   settings and data folder
├── ui/                 # the interface (HTML, CSS, JS, fonts), shared with Android
├── android/            # the Android app: a window, a bridge, and /app + /ui inside
├── assets/             # icon (.ico, .svg, .png) and its generator
└── docs/               # beginner guide and FAQ (EN · IT · ES)
```

## 🔐 Privacy and data

Everything VibeDrop stores lives in one folder on your device:

| OS | Location |
|---|---|
| Windows | `%APPDATA%\VibeDrop` |
| macOS | `~/Library/Application Support/VibeDrop` |
| Linux | `~/.config/VibeDrop` |
| Android | the app's private storage, removed when you uninstall it |

Set `MUSIC_EXTRACTOR_HOME` to use another folder (handy for portable setups and
tests). The Telegram token and chat id can also come from the `TELEGRAM_TOKEN` and
`TELEGRAM_CHAT_ID` environment variables.

## ⚖️ Responsible use

VibeDrop is meant for **personal use**. Only download audio you have the right to
use, and respect copyright and YouTube's Terms of Service.

## 🙏 Built with

- [yt-dlp](https://github.com/yt-dlp/yt-dlp) — the download engine
- [FFmpeg](https://ffmpeg.org) — audio conversion
- [pywebview](https://pywebview.flowrl.com) — the native desktop window
- [Chaquopy](https://chaquo.com/chaquopy/) — Python inside the Android app
- [LAME](https://lame.sourceforge.io) — the MP3 encoder in the Android build of FFmpeg
- [Albert Sans](https://fonts.google.com/specimen/Albert+Sans) and
  [DM Mono](https://fonts.google.com/specimen/DM+Mono) — typography

<p align="center">
  <sub>Made with ♪ for people who just want their music.</sub>
</p>
