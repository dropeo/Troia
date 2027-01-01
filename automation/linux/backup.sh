#!/usr/bin/env bash
# File backup for Linux with GNU tar: full, incremental and differential restore points, retention, checksums.
#
#   backup.sh full|incremental|differential SOURCE_DIR REPO_DIR [KEEP_CHAINS]
#   backup.sh restore REPO_DIR TARGET_DIR
#
# Repository layout: one folder per chain (a full plus the points built on it)
#   REPO/chain-20261215T220000/00-full.tar.gz      everything
#                              01-incremental.tar.gz changes since the previous point
#                              02-differential.tar.gz changes since the full
#                              *.sha256, level0.snar (state at the full), latest.snar (state at the last point)
# Restore = full + the latest differential + the incrementals after it, each checked with SHA-256 first.
# Exit codes: 0 ok, 1 usage, 2 checksum mismatch, 3 nothing to restore / no full yet, 4 tar failed (nothing is kept).
# Optional: with SHIELD_URL and SHIELD_AGENT_KEY set, every run (success or failure) is reported to
# CyberShield's Automation Center. A reporting failure never changes the backup's own result.
set -euo pipefail

START=$(date +%s.%N); MODE=${1:-}; FILES=0; BYTES=0; MSG=""
report() {
  local code=$?
  if [ -n "${SHIELD_URL:-}" ] && [ -n "${SHIELD_AGENT_KEY:-}" ] && [[ "$MODE" =~ ^(full|incremental|differential|restore)$ ]]; then
    # awk, not bc: bc writes half a second as ".5", which is not valid JSON, so quick runs were never recorded
    local dur; dur=$(LC_ALL=C awk -v a="$START" -v b="$(date +%s.%N)" 'BEGIN { printf "%.3f", b - a }' || echo 0)
    # The key goes in through a file descriptor: as an argument, any user could read it in the process list
    curl -s -m 10 -o /dev/null -X POST "${SHIELD_URL%/}/api/automation/runs" \
      -H "Content-Type: application/json" -H @<(printf 'X-Agent-Key: %s\n' "$SHIELD_AGENT_KEY") \
      -d "{\"host\":\"$(hostname -s)\",\"script\":\"backup.sh\",\"mode\":\"$MODE\",\"exitCode\":$code,\"files\":$FILES,\"bytes\":$BYTES,\"durationSec\":${dur:-0},\"message\":\"${MSG//[\"\\]/}\"}" || true
  fi
}
trap report EXIT

log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$REPO/backup.log"; }
die() { MSG=$2; echo "error: $2" >&2; exit "$1"; }

# The newest chain that has its full: a run that was killed may leave a folder without one
latest_chain() { ls "$REPO"/chain-*/00-full.tar.gz 2>/dev/null | sort | tail -1 | xargs -r -d '\n' dirname; }

backup() {
  local mode=$1 src=$2 keep=${3:-2} chain n archive snar
  [ -d "$src" ] || die 1 "source $src not found"
  umask 077   # archives hold a copy of every file, so only their owner may read them (not set for restore: tar would apply it)
  mkdir -p "$REPO"
  if [ "$mode" = full ]; then
    chain="$REPO/chain-$(date -u +%Y%m%dT%H%M%S)"
    mkdir -p "$chain"
  else
    chain=$(latest_chain) || true
    [ -n "$chain" ] || die 3 "no full backup yet: run a full first"
  fi
  n=$(printf '%02d' "$(ls "$chain"/*.tar.gz 2>/dev/null | wc -l)")
  archive="$chain/$n-$mode.tar.gz"

  # Work on copies and rename at the end: a half-written point in the chain would make every later restore fail
  snar="$chain/work.snar"
  case $mode in
    full) rm -f "$snar" ;;
    incremental) cp "$chain/latest.snar" "$snar" ;;    # changes since the previous point
    differential) cp "$chain/level0.snar" "$snar" ;;   # always compare with the full
  esac
  if ! tar --listed-incremental="$snar" -czf "$archive.part" -C "$src" .; then
    rm -f "$archive.part" "$snar"
    [ "$mode" = full ] && rmdir "$chain"
    die 4 "tar failed, $mode backup discarded"
  fi
  echo "$(sha256sum < "$archive.part" | cut -d' ' -f1)  $(basename "$archive")" > "$archive.sha256"
  [ "$mode" = full ] && cp "$snar" "$chain/level0.snar"
  mv "$archive.part" "$archive"
  # tar updated the copy: the next incremental starts from here, except after a differential
  if [ "$mode" = differential ]; then rm -f "$snar"; else mv "$snar" "$chain/latest.snar"; fi
  FILES=$(tar -tzf "$archive" | grep -vc '/$' || true); BYTES=$(stat -c%s "$archive"); MSG="$(basename "$chain")/$(basename "$archive")"
  log "$mode $(basename "$chain")/$(basename "$archive") $(du -h "$archive" | cut -f1)"

  # Retention: keep the newest KEEP_CHAINS chains (a chain is only useful complete, so it is deleted as a whole)
  if [ "$mode" = full ]; then
    ls -d "$REPO"/chain-* | sort | head -n -"$keep" | while read -r old; do rm -rf "$old"; log "retention: removed $(basename "$old")"; done
  fi
}

restore() {
  local target=$1 chain all last_diff points=()
  chain=$(latest_chain) || true
  [ -n "$chain" ] || die 3 "nothing to restore in $REPO"
  mapfile -t all < <(ls "$chain"/*.tar.gz | sort)
  points=("${all[0]}")
  last_diff=$(printf '%s\n' "${all[@]}" | grep -n differential | tail -1 | cut -d: -f1 || true)
  if [ -n "$last_diff" ]; then points+=("${all[@]:last_diff-1}"); else points+=("${all[@]:1}"); fi

  for p in "${points[@]}"; do
    (cd "$chain" && sha256sum --quiet -c "$(basename "$p").sha256") || die 2 "checksum mismatch in $(basename "$p")"
  done
  mkdir -p "$target"
  for p in "${points[@]}"; do
    tar --listed-incremental=/dev/null -xzf "$p" -C "$target"   # /dev/null: apply deletions recorded in the point
  done
  FILES=$(find "$target" -type f | wc -l); MSG="restored from $(basename "$chain")"
  log "restore $(basename "$chain") -> $target using: $(for p in "${points[@]}"; do basename "$p"; done | tr '\n' ' ')"
}

[ $# -ge 3 ] || die 1 "usage: $0 full|incremental|differential SOURCE REPO [KEEP] | restore REPO TARGET"
case $1 in
  full|incremental|differential) REPO=$3; backup "$1" "$2" "${4:-2}" ;;
  restore) REPO=$2; restore "$3" ;;
  *) die 1 "unknown mode $1" ;;
esac
