#!/usr/bin/env bash
# Builds the FFmpeg that goes inside the Android app: audio only, MP3 through
# LAME, LGPL, one small executable per CPU type and nothing else to ship.
#
#   Linux:             android/native/build-ffmpeg.sh
#   Windows (WSL):     wsl -d Ubuntu -- bash android/native/build-ffmpeg.sh
#
# Needs: bash, make, gcc, curl, python3, xz (no sudo). The first run downloads the
# Android NDK (about 700 MB) into ~/.cache/vibedrop-native; delete that folder
# when you are done. The result is copied to android/app/src/main/jniLibs/.
#
# The file is called libffmpeg.so because Android only lets an app run programs
# from its native library folder, and only files named lib*.so are put there.
set -euo pipefail

FFMPEG_VERSION=8.1.4
LAME_VERSION=3.100
LAME_SHA256=ddfe36cab873794038ae2c1210557ad34857a4b6bdc515785d1da9e175b1da1e
NDK_VERSION=r28c
API=29
ABIS="${ABIS:-arm64-v8a armeabi-v7a x86_64}"

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT="$HERE/../app/src/main/jniLibs"
WORK="${VIBEDROP_NATIVE_CACHE:-$HOME/.cache/vibedrop-native}"
mkdir -p "$WORK"
cd "$WORK"

fetch() { # url file
  [ -f "$2" ] || { echo "download: $2"; curl -fL --retry 3 -sS -o "$2.part" "$1"; mv "$2.part" "$2"; }
}

# --- toolchain ---------------------------------------------------------------
NDK="${ANDROID_NDK_LINUX:-$WORK/android-ndk-$NDK_VERSION}"
if [ ! -d "$NDK" ]; then
  fetch "https://dl.google.com/android/repository/android-ndk-$NDK_VERSION-linux.zip" ndk.zip
  echo "unpack: NDK"
  # `unzip` is not installed everywhere; Python is. zipfile alone would drop the
  # executable bits and turn the toolchain's symlinks into text files.
  python3 -I - "$WORK/ndk.zip" "$WORK/ndk.tmp" <<'PY'
import os, stat, sys, zipfile
archive, target = sys.argv[1:3]
with zipfile.ZipFile(archive) as z:
    for item in z.infolist():
        mode = item.external_attr >> 16
        if stat.S_ISLNK(mode):
            path = os.path.join(target, item.filename)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            os.symlink(z.read(item).decode(), path)
            continue
        path = z.extract(item, target)
        if mode and not item.is_dir():
            os.chmod(path, stat.S_IMODE(mode))
PY
  mv "ndk.tmp/android-ndk-$NDK_VERSION" "$NDK"
  rmdir ndk.tmp
  rm -f ndk.zip
fi
TOOLS="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"

# --- sources -----------------------------------------------------------------
fetch "https://ffmpeg.org/releases/ffmpeg-$FFMPEG_VERSION.tar.xz" "ffmpeg-$FFMPEG_VERSION.tar.xz"
fetch "https://downloads.sourceforge.net/project/lame/lame/$LAME_VERSION/lame-$LAME_VERSION.tar.gz" "lame-$LAME_VERSION.tar.gz"
echo "$LAME_SHA256  lame-$LAME_VERSION.tar.gz" | sha256sum -c -
[ -d "ffmpeg-$FFMPEG_VERSION" ] || tar xf "ffmpeg-$FFMPEG_VERSION.tar.xz"
[ -d "lame-$LAME_VERSION" ] || tar xf "lame-$LAME_VERSION.tar.gz"

JOBS="$(nproc)"

for ABI in $ABIS; do
  case "$ABI" in
    arm64-v8a)    TRIPLE=aarch64-linux-android;      ARCH=aarch64; EXTRA="" ;;
    armeabi-v7a)  TRIPLE=armv7a-linux-androideabi;   ARCH=arm;     EXTRA="--disable-neon" ;;
    x86_64)       TRIPLE=x86_64-linux-android;       ARCH=x86_64;  EXTRA="--disable-x86asm" ;;
    *) echo "unknown ABI: $ABI" >&2; exit 1 ;;
  esac
  CC="$TOOLS/$TRIPLE$API-clang"
  PREFIX="$WORK/prefix-$ABI"
  mkdir -p "$PREFIX"

  # --- LAME: the MP3 encoder ---
  if [ ! -f "$PREFIX/lib/libmp3lame.a" ]; then
    echo "== LAME for $ABI"
    mkdir -p "build-lame-$ABI"
    # LAME's config.sub predates Android and arm64; --host only has to look foreign.
    (cd "build-lame-$ABI" && "../lame-$LAME_VERSION/configure" \
        --host="${ARCH/aarch64/arm}-linux" --prefix="$PREFIX" \
        --disable-shared --enable-static --disable-frontend --disable-decoder --disable-gtktest \
        CC="$CC" AR="$TOOLS/llvm-ar" RANLIB="$TOOLS/llvm-ranlib" STRIP="$TOOLS/llvm-strip" \
        CFLAGS="-O2 -fPIC -Wno-implicit-function-declaration" >configure.out 2>&1 \
      && make -j"$JOBS" >make.out 2>&1 && make install >install.out 2>&1) \
      || { tail -30 "build-lame-$ABI"/*.out; exit 1; }
  fi

  # --- FFmpeg: only what turning a YouTube download into an MP3 needs ---
  echo "== FFmpeg for $ABI"
  mkdir -p "build-ffmpeg-$ABI"
  (cd "build-ffmpeg-$ABI" && "../ffmpeg-$FFMPEG_VERSION/configure" \
      --prefix="$PREFIX" --target-os=android --arch="$ARCH" --enable-cross-compile \
      --cc="$CC" --cxx="$CC++" --ar="$TOOLS/llvm-ar" --ranlib="$TOOLS/llvm-ranlib" \
      --nm="$TOOLS/llvm-nm" --strip="$TOOLS/llvm-strip" --host-cc=gcc \
      --extra-cflags="-I$PREFIX/include -O2" \
      --extra-ldflags="-L$PREFIX/lib -Wl,-z,max-page-size=16384" \
      --enable-pic --enable-small --disable-debug --disable-doc --disable-network \
      --disable-autodetect --disable-everything --enable-pthreads \
      --disable-shared --enable-static $EXTRA \
      --disable-ffplay --disable-ffprobe --enable-ffmpeg \
      --enable-libmp3lame \
      --enable-protocol=file,pipe,concat \
      --enable-demuxer=matroska,mov,ogg,mp3,aac,flac,wav,mpegts,concat \
      --enable-muxer=mp3,mp4,ipod,mov,adts,null \
      --enable-decoder=opus,vorbis,aac,aac_latm,mp3,mp3float,flac,alac,ac3,eac3,pcm_s16le \
      --enable-encoder=libmp3lame,pcm_s16le \
      --enable-parser=aac,aac_latm,opus,vorbis,mpegaudio,flac,ac3 \
      --enable-bsf=aac_adtstoasc,setts \
      --enable-filter=aresample,aformat,anull,atrim,volume \
      >configure.out 2>&1 && make -j"$JOBS" ffmpeg >make.out 2>&1) \
      || { tail -40 "build-ffmpeg-$ABI"/*.out; exit 1; }

  mkdir -p "$OUT/$ABI"
  "$TOOLS/llvm-strip" -o "$OUT/$ABI/libffmpeg.so" "build-ffmpeg-$ABI/ffmpeg"
  ls -l "$OUT/$ABI/libffmpeg.so"
done
echo "done"
