#!/usr/bin/env bash
# Undo installs: remove what install.sh added, then restore what it backed up.
#
#   ./uninstall.sh                 undo every install, newest first (back to your original setup)
#   ./uninstall.sh <backup-dir>    undo only that one install (see <config>/backups/)
set -euo pipefail

DEST=${CLAUDE_CONFIG_DIR:-$HOME/.claude}

restore_one() {
  local bk=$1
  [ -f "$bk/manifest.txt" ] || { echo "skipping $bk (no manifest)"; return 0; }
  echo "Undoing $bk"
  # 1. remove everything that install put in place
  while read -r kind rel; do
    [ "$kind" = installed ] || continue
    rm -rf "${DEST:?}/$rel"
    echo "  removed $rel"
  done < "$bk/manifest.txt"
  # 2. put back what it replaced
  while read -r kind rel; do
    [ "$kind" = backed-up ] || continue
    mkdir -p "$DEST/$(dirname "$rel")"
    cp -a "$bk/$rel" "$DEST/$rel"
    echo "  restored $rel"
  done < "$bk/manifest.txt"
}

if [ -n "${1:-}" ]; then
  restore_one "$1"
else
  found=0
  for bk in $(ls -d "$DEST"/backups/claude-code-setup-* 2>/dev/null | sort -r); do
    found=1
    restore_one "$bk"
  done
  [ "$found" = 1 ] || { echo "No installs found under $DEST/backups." >&2; exit 1; }
fi
echo "Done. Restart Claude Code. Backup folders are kept under $DEST/backups/."
