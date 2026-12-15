#!/usr/bin/env bash
# Install this Claude Code setup into ~/.claude (or $CLAUDE_CONFIG_DIR).
#
#   ./install.sh                 install skills + guard scripts
#   ./install.sh --settings      also merge hooks and permission rules into settings.json
#   ./install.sh --claude-md     also install the global CLAUDE.md template
#   ./install.sh --dry-run       show what would happen, change nothing
#   ./install.sh --no-skills --no-guards   skip those parts
#
# Everything it replaces is copied to <config>/backups/claude-code-setup-<time>/ first,
# and ./uninstall.sh can undo the install from that backup.
set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
DEST=${CLAUDE_CONFIG_DIR:-$HOME/.claude}
DRY=0 SETTINGS=0 CLAUDE_MD=0 SKILLS=1 GUARDS=1

for arg in "$@"; do
  case "$arg" in
    --settings) SETTINGS=1 ;;
    --claude-md) CLAUDE_MD=1 ;;
    --no-skills) SKILLS=0 ;;
    --no-guards) GUARDS=0 ;;
    --dry-run) DRY=1 ;;
    -h|--help) sed -n '2,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

command -v node >/dev/null || { echo "node is required (guards and settings merge run on it). Install Node.js 18+." >&2; exit 1; }

TS=$(date +%Y%m%d-%H%M%S)
BK="$DEST/backups/claude-code-setup-$TS"
MANIFEST="$BK/manifest.txt"

say() { echo "$*"; }
run() { if [ "$DRY" = 1 ]; then echo "  [dry-run] $*"; else "$@"; fi; }
log() { [ "$DRY" = 1 ] || echo "$1 $2" >> "$MANIFEST"; }

# backup <relative path under $DEST>: copy an existing file or folder into the backup
backup() {
  local rel=$1
  [ -e "$DEST/$rel" ] || return 0
  run mkdir -p "$BK/$(dirname "$rel")"
  run cp -a "$DEST/$rel" "$BK/$rel"
  log backed-up "$rel"
  say "  backed up $rel"
}

run mkdir -p "$DEST"
[ "$DRY" = 1 ] || { mkdir -p "$BK"; : > "$MANIFEST"; }
say "Installing into $DEST (backup: $BK)"

if [ "$SKILLS" = 1 ]; then
  say "Skills:"
  run mkdir -p "$DEST/skills"
  for dir in "$HERE"/skills/*/; do
    name=$(basename "$dir")
    backup "skills/$name"
    [ -e "$DEST/skills/$name" ] && run rm -rf "$DEST/skills/$name"
    run cp -a "$dir" "$DEST/skills/$name"
    log installed "skills/$name"
    say "  installed skills/$name"
  done
fi

if [ "$GUARDS" = 1 ]; then
  say "Guards:"
  ls "$HERE"/guards/*.js >/dev/null 2>&1 || { echo "  no guard scripts found in $HERE/guards" >&2; exit 1; }
  run mkdir -p "$DEST/guards/global"
  for f in "$HERE"/guards/*; do
    [ -f "$f" ] || continue
    rel="guards/global/$(basename "$f")"
    backup "$rel"
    run cp -a "$f" "$DEST/$rel"
    log installed "$rel"
    say "  installed $rel"
  done
fi

if [ "$CLAUDE_MD" = 1 ]; then
  say "CLAUDE.md:"
  if [ -e "$DEST/CLAUDE.md" ]; then
    run cp -a "$HERE/claude/CLAUDE.md" "$DEST/CLAUDE.md.new"
    log installed "CLAUDE.md.new"
    say "  you already have a CLAUDE.md, so the template was saved as $DEST/CLAUDE.md.new."
    say "  Merge what you want from it, then delete the .new file."
  else
    run cp -a "$HERE/claude/CLAUDE.md" "$DEST/CLAUDE.md"
    log installed "CLAUDE.md"
    say "  installed CLAUDE.md (edit it: see docs/customizing.md)"
  fi
fi

if [ "$SETTINGS" = 1 ]; then
  say "settings.json:"
  if [ -e "$DEST/settings.json" ]; then backup settings.json; else log installed settings.json; fi
  if [ "$DRY" = 1 ]; then
    node "$HERE/scripts/merge-settings.js" "$HERE/claude/settings.example.json" "$DEST/settings.json" --dry-run
  else
    node "$HERE/scripts/merge-settings.js" "$HERE/claude/settings.example.json" "$DEST/settings.json"
  fi
fi

say ""
say "Done. Next:"
say "  1. Restart Claude Code."
[ "$GUARDS" = 1 ] && say "  2. Check the guards:  node \"$DEST/guards/global/selftest.js\""
[ "$SETTINGS" = 0 ] && say "  3. Turn the guards on:  ./install.sh --settings   (or merge claude/settings.example.json by hand)"
say "  Undo any time:  ./uninstall.sh"
