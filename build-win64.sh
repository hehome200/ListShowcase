#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
RUNTIME_ZIP="${1:-/home/hehome200/.local/share/1tistory/video-assets/inbox/tmp/中华工商时报/Rank500-v1.0-Win64.zip}"
BUILD_DIR="$ROOT/build/runtime"
OUT_DIR="$ROOT/dist"
VERSION="$(node -p "require('$ROOT/package.json').version.split('.').slice(0,2).join('.')")"
OUT="$OUT_DIR/ListShowcase-v$VERSION-Win64.zip"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR" "$OUT_DIR"
unzip -q "$RUNTIME_ZIP" -d "$BUILD_DIR"

WIN="$BUILD_DIR/win"
rm -rf "$WIN/resources/app"
mkdir -p "$WIN/resources/app"
cp "$ROOT/package.json" "$ROOT/main.js" "$ROOT/index.html" "$ROOT/style.css" "$ROOT/data.mjs" "$ROOT/app.mjs" "$ROOT/preset-data.mjs" "$WIN/resources/app/"
if [ -d "$ROOT/assets" ]; then cp -r "$ROOT/assets" "$WIN/resources/app/"; fi

if [ -f "$WIN/Rank500.exe" ]; then
  mv "$WIN/Rank500.exe" "$WIN/ListShowcase.exe"
fi

cat > "$WIN/使用说明.txt" <<'TXT'
完整解压，双击 ListShowcase.exe。
全屏展示：点击封面两个入口进入板块；左侧列表支持按住拖动、滚轮滚动（带惯性缓动），点击条目切换内容；空闲时显示上下滑动提示图标；右下角圆形图标回到封面。
鼠标点击显示涟漪动画；120 秒无操作自动返回封面；Esc 返回封面，Alt+F4 退出。
标题、入口文案等也可在 resources/app/data.mjs 中修改；图片素材放在 resources/app/assets/。
TXT

rm -f "$OUT"
python3 - "$BUILD_DIR" "$OUT" <<'PY'
import os, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for base, dirs, files in os.walk(root):
        dirs.sort()
        files.sort()
        for name in files:
            path = os.path.join(base, name)
            z.write(path, os.path.relpath(path, root))
PY
rm -rf "$BUILD_DIR"
ls -lh "$OUT"
