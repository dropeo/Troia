#!/usr/bin/env bash
# Self-test: builds a chain full -> incremental -> differential -> incremental, restores it,
# and checks the result is identical to the source (including a deleted file staying deleted).
set -euo pipefail
cd "$(dirname "$0")"
D=$(mktemp -d); SRC=$D/src; REPO=$D/repo
mkdir -p "$SRC/docs"; echo one > "$SRC/docs/a.txt"; echo two > "$SRC/b.txt"
./backup.sh full "$SRC" "$REPO"; sleep 1
echo three > "$SRC/c.txt";                       ./backup.sh incremental "$SRC" "$REPO"; sleep 1
echo more >> "$SRC/docs/a.txt"; rm "$SRC/b.txt";  ./backup.sh differential "$SRC" "$REPO"; sleep 1
echo four > "$SRC/d.txt";                        ./backup.sh incremental "$SRC" "$REPO"
./backup.sh restore "$REPO" "$D/out"
diff -r "$SRC" "$D/out" && echo "PASS: restore identical to source"
# A corrupted restore point must stop the restore
echo x >> "$(ls "$REPO"/chain-*/03-incremental.tar.gz)"
if ./backup.sh restore "$REPO" "$D/out2" 2>/dev/null; then echo "FAIL: corruption not detected"; exit 1; else echo "PASS: corruption detected (exit $?)"; fi
# Retention: three fulls with KEEP=2 leave two chains
sleep 1; ./backup.sh full "$SRC" "$REPO" 2; sleep 1; ./backup.sh full "$SRC" "$REPO" 2
[ "$(ls -d "$REPO"/chain-* | wc -l)" = 2 ] && echo "PASS: retention kept 2 chains"
# Backups hold a copy of every file: only their owner may read them, and a restore keeps the original permissions
[ -z "$(find "$REPO" -perm /077)" ] && echo "PASS: repository is private" || { echo "FAIL: others can read the backups"; exit 1; }
[ "$(stat -c%a "$D/out/c.txt")" = "$(stat -c%a "$SRC/c.txt")" ] && echo "PASS: restore keeps permissions"
