#!/usr/bin/env python3
"""Расписание -> board/data.json (cron: */5 * * * *)."""
import argparse
import datetime as dt
import hashlib
import json
import os
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "board" / "data.json"
TZ = dt.timezone(dt.timedelta(hours=3))


def log(msg):
    print(f"{dt.datetime.now(TZ):%Y-%m-%d %H:%M:%S} {msg}", flush=True)


def fetch_raw(cfg, source):
    if source == "mock":
        import mock
        return mock.make_raw()
    req = urllib.request.Request(cfg["api"]["url"])
    token = os.environ.get(cfg["api"].get("token_env", ""), "")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=cfg["api"].get("timeout", 15)) as r:
        return json.load(r)


def normalize(raw):
    """Формат API -> список занятий."""
    out = []
    for r in raw["events"]:
        if r.get("status") == "cancelled":
            continue
        out.append({
            "id": r["id"], "room": r["room"], "group": r["group"],
            "teacher": r["teacher"], "subject": r["subject"],
            "kind": r.get("kind", "lecture"),
            "start": r["start"], "end": r["end"],
            "status": r.get("status", "ok"),
        })
    out.sort(key=lambda e: (e["start"], e["room"]))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", choices=["mock", "api"])
    args = ap.parse_args()
    cfg = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
    source = args.source or ("api" if cfg["api"]["url"] else "mock")

    try:
        events = normalize(fetch_raw(cfg, source))
    except Exception as exc:
        log(f"ERROR ({source}): {exc!r}")
        return 1

    content = {"settings": cfg["settings"], "events": events}
    version = hashlib.sha1(json.dumps(content, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]

    old_version = None
    if OUT.exists():
        try:
            old_version = json.loads(OUT.read_text(encoding="utf-8")).get("version")
        except Exception:
            pass

    payload = {"version": version, "checked": dt.datetime.now(TZ).isoformat(), **content}
    OUT.parent.mkdir(exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=OUT.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    os.replace(tmp, OUT)  # атомарная запись
    os.chmod(OUT, 0o644)

    log(f"{source}: {len(events)} событий, " + ("ИЗМЕНЕНО " + str(old_version) + " -> " + version if version != old_version else "без изменений " + version))
    return 0


if __name__ == "__main__":
    sys.exit(main())