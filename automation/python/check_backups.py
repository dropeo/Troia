"""Backup health check for schedulers and monitoring (Task Scheduler, cron, Zabbix external check).

Reads /api/backup from CyberShield and exits:
  0 = all jobs OK, 1 = warnings, 2 = failed jobs or RPO breached, 3 = cannot read the data.
Credentials come from environment variables, never from arguments (they would show in process lists).

  SHIELD_URL=https://shield-v2-tau.vercel.app SHIELD_USER=analyst SHIELD_PASSWORD=... python check_backups.py
"""
import json
import os
import sys
import urllib.request


def call(url, data=None, token=None):
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    with urllib.request.urlopen(req, timeout=90) as res:  # 90 s: the free API host may be waking up
        return json.load(res)


def evaluate(o):
    """Pure function so it can be tested without a server: returns (exit_code, message)."""
    if o["status"] in ("ERROR", "DISCONNECTED"):
        return 3, f"{o['source']}: {o['status']} - {o.get('message')}"
    label = " [SIMULATION]" if o["status"] == "SIMULATION" else ""
    failed = [j["name"] for j in o["jobs"] if j["lastResult"] == "FAILED"]
    if failed or o["rpoBreaches"]:
        return 2, f"CRITICAL{label}: failed={failed} rpo_breaches={o['rpoBreaches']}"
    if o["warning"]:
        return 1, f"WARNING{label}: {o['warning']} job(s) with warnings"
    return 0, f"OK{label}: {len(o['jobs'])} jobs"


def main():
    base = os.environ.get("SHIELD_URL", "http://localhost:8080").rstrip("/")
    try:
        token = call(f"{base}/api/auth/login", {"username": os.environ["SHIELD_USER"], "password": os.environ["SHIELD_PASSWORD"]})["token"]
        code, msg = evaluate(call(f"{base}/api/backup", token=token))
    except Exception as e:  # report and exit with "unknown", never a stack trace in the monitoring console
        code, msg = 3, f"UNKNOWN: {type(e).__name__}: {e}"
    print(msg)
    sys.exit(code)


if __name__ == "__main__":
    main()
