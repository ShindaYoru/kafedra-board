"""Мок-данные расписания."""
import datetime as dt
import random

TZ = dt.timezone(dt.timedelta(hours=3))
ROOMS = ["Б-209-1", "Б-209-2"]
GROUPS = ["КМБО 21-24", "КМБО 22-24", "КМБО 23-24"]
WEEKS = 4
LESSONS = [
    ("12:40", "14:10", "Анализ и проектирование информационных систем", "Рыжик Д. А.", "practice"),
    ("14:20", "15:50", "Численные методы", "Крыжановский Ю. М.", "lecture"),
    ("16:20", "17:50", "Теория вероятностей и математическая статистика", "Воронов Г. Б.", "lecture"),
    ("18:00", "19:30", "Функциональный анализ", "Плаченов А. Б.", "lecture"),
]


def _dt(day, hm):
    h, m = map(int, hm.split(":"))
    return dt.datetime(day.year, day.month, day.day, h, m, tzinfo=TZ).isoformat()


def make_raw(today=None):
    today = today or dt.datetime.now(TZ).date()
    events = []
    for w in range(WEEKS):
        day = today + dt.timedelta(days=7 * w)
        for i, (a, b, subject, teacher, kind) in enumerate(LESSONS):
            events.append({
                "id": f"{day}-{i}",
                "room": random.Random(f"{day}-{i}").choice(ROOMS),
                "group": GROUPS[i % len(GROUPS)], "teacher": teacher, "subject": subject, "kind": kind,
                "start": _dt(day, a), "end": _dt(day, b), "status": "ok",
            })
    return {"events": events}