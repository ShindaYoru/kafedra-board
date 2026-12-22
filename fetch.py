#!/usr/bin/env python3
"""Расписание -> board/data.json (cron: */5 * * * *)."""
import datetime as dt
import hashlib
import json
import mock
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "board" / "data.json"
TZ = dt.timezone(dt.timedelta(hours=3))


def log(msg):
    print(f"{dt.datetime.now(TZ):%Y-%m-%d %H:%M:%S} {msg}", flush=True)


def normalize(raw):
    """Сырые данные -> список занятий."""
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
    cfg = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))

    try:
        events = normalize(mock.make_raw())
    except Exception as exc:
        log(f"ERROR: {exc!r}")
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

    log(f"{len(events)} событий, " + ("ИЗМЕНЕНО " + str(old_version) + " -> " + version if version != old_version else "без изменений " + version))
    return 0


if __name__ == "__main__":
    sys.exit(main())