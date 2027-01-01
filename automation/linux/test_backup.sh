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
# The agent key must reach curl without being an argument, which every user can see in the process list
mkdir "$D/bin"
cat > "$D/bin/curl" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$@" > "$CURL_LOG.args"
for a in "$@"; do case $a in @*) cat "${a#@}" > "$CURL_LOG.header" ;; esac; done
STUB
chmod +x "$D/bin/curl"
sleep 1; CURL_LOG="$D/curl" PATH="$D/bin:$PATH" SHIELD_URL=http://localhost SHIELD_AGENT_KEY=secret-key ./backup.sh full "$SRC" "$REPO" 2
if grep -q secret-key "$D/curl.args"; then echo "FAIL: key visible in the process list"; exit 1; fi
grep -qx "X-Agent-Key: secret-key" "$D/curl.header" && echo "PASS: key sent but not visible"
# A run shorter than a second must still be reported as valid JSON
grep '^{' "$D/curl.args" | python3 -m json.tool > /dev/null && echo "PASS: report is valid JSON" || { echo "FAIL: report is not valid JSON"; exit 1; }
# A backup that fails half-way leaves nothing behind: the points made before it still restore
cat > "$D/bin/tar" <<STUB
#!/usr/bin/env bash
"$(command -v tar)" "\$@"; exit 2
STUB
chmod +x "$D/bin/tar"
REPO2=$D/repo2; ./backup.sh full "$SRC" "$REPO2"; sleep 1
for mode in incremental differential full; do
  code=0; PATH="$D/bin:$PATH" ./backup.sh "$mode" "$SRC" "$REPO2" 2>/dev/null || code=$?
  [ "$code" = 4 ] || { echo "FAIL: a failed $mode exited with $code"; exit 1; }
done
echo five > "$SRC/e.txt"; ./backup.sh incremental "$SRC" "$REPO2"
./backup.sh restore "$REPO2" "$D/out3"
diff -r "$SRC" "$D/out3" && echo "PASS: failed backups do not break the chain"
