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
# Exit codes: 0 ok, 1 usage, 2 checksum mismatch, 3 nothing to restore / no full yet.
set -euo pipefail

log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$REPO/backup.log"; }
die() { echo "error: $2" >&2; exit "$1"; }

backup() {
  local mode=$1 src=$2 keep=${3:-2} chain n archive snar
  [ -d "$src" ] || die 1 "source $src not found"
  mkdir -p "$REPO"
  if [ "$mode" = full ]; then
    chain="$REPO/chain-$(date -u +%Y%m%dT%H%M%S)"
    mkdir -p "$chain"
  else
    chain=$(ls -d "$REPO"/chain-* 2>/dev/null | sort | tail -1) || true
    [ -n "$chain" ] || die 3 "no full backup yet: run a full first"
  fi
  n=$(printf '%02d' "$(ls "$chain"/*.tar.gz 2>/dev/null | wc -l)")
  archive="$chain/$n-$mode.tar.gz"

  case $mode in
    full|incremental) snar="$chain/latest.snar" ;;                   # tar updates it: next point starts from here
    differential) snar="$chain/diff.snar"; cp "$chain/level0.snar" "$snar" ;;  # always compare with the full
  esac
  tar --listed-incremental="$snar" -czf "$archive" -C "$src" .
  [ "$mode" = full ] && cp "$snar" "$chain/level0.snar"
  [ "$mode" = differential ] && rm -f "$snar"
  (cd "$chain" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
  log "$mode $(basename "$chain")/$(basename "$archive") $(du -h "$archive" | cut -f1)"

  # Retention: keep the newest KEEP_CHAINS chains (a chain is only useful complete, so it is deleted as a whole)
  if [ "$mode" = full ]; then
    ls -d "$REPO"/chain-* | sort | head -n -"$keep" | while read -r old; do rm -rf "$old"; log "retention: removed $(basename "$old")"; done
  fi
}

restore() {
  local target=$1 chain all last_diff points=()
  chain=$(ls -d "$REPO"/chain-* 2>/dev/null | sort | tail -1) || true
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
  log "restore $(basename "$chain") -> $target using: $(for p in "${points[@]}"; do basename "$p"; done | tr '\n' ' ')"
}

[ $# -ge 3 ] || die 1 "usage: $0 full|incremental|differential SOURCE REPO [KEEP] | restore REPO TARGET"
case $1 in
  full|incremental|differential) REPO=$3; backup "$1" "$2" "${4:-2}" ;;
  restore) REPO=$2; restore "$3" ;;
  *) die 1 "unknown mode $1" ;;
esac
