#!/bin/sh
# Builds "Deadly good poker.app" into the folder given (default: build/), using only Apple's command line tools.
# Usage: sh mac/build.sh [folder] [version]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-build}; V=${2:-2.$(git rev-list --count HEAD)}; ID=${DGP_ID:-local.deadlygoodpoker}
FEED=${DGP_FEED:-https://api.github.com/repos/more-minotaur/deadly-good-poker/releases/latest}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; A="$T/Deadly good poker.app"; I="$T/i.iconset"; mkdir "$I"
mkdir -p "$OUT" "$A/Contents/MacOS" "$A/Contents/Resources/game/css" "$A/Contents/Resources/game/js"
for c in arm64 x86_64; do swiftc -O -target $c-apple-macosx12.0 -o "$T/$c" mac/main.swift mac/updater.swift & P="$P $!"; done; for p in $P; do wait $p; done
lipo -create "$T/arm64" "$T/x86_64" -output "$A/Contents/MacOS/poker"
swiftc -o "$T/icon" mac/icon.swift; "$T/icon" "$T/i.png"
for s in 16 32 128 256 512; do sips -z $s $s "$T/i.png" --out "$I/icon_${s}x$s.png" >/dev/null; d=$((s*2)); sips -z $d $d "$T/i.png" --out "$I/icon_${s}x$s@2x.png" >/dev/null; done
iconutil -c icns -o "$A/Contents/Resources/icon.icns" "$I"
cp mac/update.js "$A/Contents/Resources/"; cp index.html "$A/Contents/Resources/game/"; cp css/*.css "$A/Contents/Resources/game/css/"; cp js/*.js "$A/Contents/Resources/game/js/"
cat > "$A/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleName</key><string>Deadly good poker</string><key>CFBundleIdentifier</key><string>$ID</string><key>CFBundleExecutable</key><string>poker</string><key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>$V</string><key>CFBundleVersion</key><string>$V</string><key>DGPFeed</key><string>$FEED</string><key>LSMinimumSystemVersion</key><string>12.0</string><key>NSHighResolutionCapable</key><true/><key>LSApplicationCategoryType</key><string>public.app-category.card-games</string></dict></plist>
P
codesign --force -s - "$A"
rm -rf "$OUT/Deadly good poker.app"; mv "$A" "$OUT/"; echo "Built version $V in $OUT"
