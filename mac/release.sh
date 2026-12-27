#!/bin/sh
# Builds the Mac app from the latest commit and puts it on GitHub as a new release. Installed copies then offer it as an update.
# GitHub runs this after every push to main (.github/workflows/release.yml).
# Usage: sh mac/release.sh "What changed"      (needs the gh command, signed in)
set -e
cd "$(dirname "$0")/.."
R=more-minotaur/deadly-good-poker; V=2.$(git rev-list --count HEAD); H=$(git rev-parse HEAD); Z=Deadly-good-poker-mac.zip
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
if [ "$(gh api repos/$R/commits/main --jq .sha)" != "$H" ]; then
  [ -n "$GITHUB_ACTIONS" ] && { echo "There's a newer change, which will release itself."; exit 0; }
  echo "Push your changes first."; exit 1
fi
gh release view "v$V" -R $R >/dev/null 2>&1 && { echo "Version $V is already out."; exit 0; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
sh mac/build.sh "$T" "$V"; A="$T/Deadly good poker.app"; codesign -v "$A"
DGP_SELFTEST=1 "$A/Contents/MacOS/poker" | tee "$T/log"; grep -q "errors 0" "$T/log" || { echo "The app didn't pass its own test, so nothing was released."; exit 1; }
ditto -c -k --keepParent "$A" "$T/$Z"
gh release create "v$V" "$T/$Z" -R $R --target "$H" --title "Version $V" --notes "${1:-$(git log -1 --format=%s)}" --latest
