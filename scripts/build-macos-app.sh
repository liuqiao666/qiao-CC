#!/bin/zsh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="Claude Code"
BUILD_DIR="$ROOT_DIR/desktop-app/build"
APP_DIR="$BUILD_DIR/$APP_NAME.app"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"
SOURCE_FILE="$ROOT_DIR/desktop-app/Sources/main.swift"
RAW_ICON="$ROOT_DIR/desktop-app/Resources/claude-code-favicon.ico"
PNG_ICON="$ROOT_DIR/desktop-app/Resources/AppIcon.png"
ICONSET_DIR="$ROOT_DIR/desktop-app/Resources/AppIcon.iconset"
ICNS_FILE="$ROOT_DIR/desktop-app/Resources/AppIcon.icns"

mkdir -p "$BUILD_DIR" "$MACOS_DIR" "$RESOURCES_DIR" "$ROOT_DIR/desktop-app/Resources"

echo "下载官方 Claude 图标资源…"
curl -fsSL "https://www.anthropic.com/favicon.ico" -o "$RAW_ICON"

echo "生成应用图标…"
sips -s format png "$RAW_ICON" --out "$PNG_ICON" >/dev/null
sips -z 1024 1024 "$PNG_ICON" --out "$PNG_ICON" >/dev/null

rm -rf "$ICONSET_DIR"
mkdir -p "$ICONSET_DIR"

for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$PNG_ICON" --out "$ICONSET_DIR/icon_${size}x${size}.png" >/dev/null
done

for size in 16 32 128 256 512; do
  scale=$((size * 2))
  sips -z "$scale" "$scale" "$PNG_ICON" --out "$ICONSET_DIR/icon_${size}x${size}@2x.png" >/dev/null
done

iconutil -c icns "$ICONSET_DIR" -o "$ICNS_FILE"
cp "$ICNS_FILE" "$RESOURCES_DIR/AppIcon.icns"

echo "写入应用配置…"
cat > "$CONTENTS_DIR/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "https://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>zh_CN</string>
  <key>CFBundleExecutable</key>
  <string>${APP_NAME}</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.liuqiao.claudecode.webapp</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.developer-tools</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>ClaudeCodeProjectRoot</key>
  <string>${ROOT_DIR}</string>
</dict>
</plist>
PLIST

echo "编译原生桌面应用…"
swiftc \
  -O \
  -framework AppKit \
  -framework WebKit \
  -framework Network \
  "$SOURCE_FILE" \
  -o "$MACOS_DIR/$APP_NAME"

chmod +x "$MACOS_DIR/$APP_NAME"
xattr -cr "$APP_DIR" || true

if command -v codesign >/dev/null 2>&1; then
  echo "执行本地签名…"
  codesign --force --deep --sign - "$APP_DIR" >/dev/null
fi

echo "构建完成：$APP_DIR"
