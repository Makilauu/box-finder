#!/usr/bin/env bash
# Puts a new version online without any downtime:   npm run deploy
# Goes back to the version that was there before:   npm run deploy -- --undo
#
# The web server shows the folder `build`. Nothing is ever built in it: the new
# version is made and checked in `dist`, then takes its place in one move.
set -euo pipefail
cd "$(dirname "$0")/.."

LIVE=build
NEXT=build_next
PREVIOUS=build_previous
# A page opened before the change still asks for its own files. The days count from when they were made, and a version
# may stay online for months before another takes its place.
KEEP_DAYS=400

# Exchanges two folders. Where the system cannot do it in one move, it takes two, a millisecond apart.
exchange() {
  if ! mv --exchange --no-target-directory "$1" "$2" 2>/dev/null; then
    mv "$2" "$2.leaving" && mv "$1" "$2" && mv "$2.leaving" "$1"
  fi
}

if [[ "${1:-}" == "--undo" ]]; then
  [[ -f "$PREVIOUS/index.html" ]] || { echo "There is no version to go back to." >&2; exit 1; }
  exchange "$PREVIOUS" "$LIVE"
  echo "The version before is online again. Run the same command to change your mind."
  exit
fi

npm run check # types, code rules, tests, then the build in dist

for page in index.html shared.html 404.html; do
  [[ -s "dist/$page" ]] || { echo "dist/$page is missing: nothing was changed online." >&2; exit 1; }
done
# Every file the pages ask for is there.
grep -hoE '(src|href)="/[^"]+"' dist/*.html | sed -E 's/^[^"]*"\/|"$//g' | sort -u | while read -r file; do
  [[ -z "$file" || -e "dist/$file" ]] || { echo "dist/$file is missing: nothing was changed online." >&2; exit 1; }
done

rm -rf "$NEXT"
cp -r dist "$NEXT"
if [[ -d "$LIVE/static" ]]; then
  find "$LIVE/static" -type f -mtime "-$KEEP_DAYS" -print0 | while IFS= read -r -d '' file; do
    kept="$NEXT/static/${file#"$LIVE/static/"}"
    [[ -e "$kept" ]] || { mkdir -p "$(dirname "$kept")" && cp -p "$file" "$kept"; }
  done
fi

if [[ -d "$LIVE" ]]; then
  exchange "$NEXT" "$LIVE"
  rm -rf "$PREVIOUS"
  mv "$NEXT" "$PREVIOUS"
else
  mv "$NEXT" "$LIVE"
fi
echo "Online. To go back: npm run deploy -- --undo"
