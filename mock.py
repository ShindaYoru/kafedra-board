"""Мок-данные расписания."""
import datetime as dt
import random

TZ = dt.timezone(dt.timedelta(hours=3))
SLOTS = [("08:30", "10:05"), ("10:15", "11:50"), ("12:00", "13:35"),
         ("13:50", "15:25"), ("15:45", "17:15"), ("17:25", "19:00")]
TEACHERS = ["Андреев А.А.", "Борисова Е.В.", "Волков С.П.", "Громова Н.И.",
            "Дмитриев К.О.", "Егорова М.А.", "Жуков Т.Л.", "Зайцева О.Р.",
            "Исаев Р.Д.", "Козлова Л.Ю."]
SUBJECTS = ["Алгоритмы и структуры данных", "Базы данных", "Операционные системы",
            "Компьютерные сети", "Машинное обучение", "Архитектура ЭВМ",
            "Web-технологии", "Теория вероятностей", "Языки программирования"]
GROUPS = ["ИУ7-11", "ИУ7-21", "ИУ7-31", "ИУ7-41", "ИУ7-51", "ИУ7-61",
          "ИУ7-71", "ИУ7-81", "ИУ7-12", "ИУ7-22"]
ROOMS = ["Б-209-1", "Б-209-2", "Б-301", "Б-114"]
KINDS = ["lecture", "seminar", "lab", "lab"]


def _dt(day, hm):
    h, m = map(int, hm.split(":"))
    return dt.datetime(day.year, day.month, day.day, h, m, tzinfo=TZ).isoformat()


def make_raw(today=None):
    today = today or dt.datetime.now(TZ).date()
    events = []
    for off in range(-3, 22):
        day = today + dt.timedelta(days=off)
        if day.weekday() >= 6:
            continue
        rnd = random.Random(day.toordinal())
        for room in ROOMS:
            for i, (a, b) in enumerate(SLOTS):
                if rnd.random() < (0.65 if room.startswith("Б-209") else 0.35):
                    events.append({
                        "id": f"{day}-{room}-{i}", "room": room,
                        "group": rnd.choice(GROUPS), "teacher": rnd.choice(TEACHERS),
                        "subject": rnd.choice(SUBJECTS), "kind": rnd.choice(KINDS),
                        "start": _dt(day, a), "end": _dt(day, b), "status": "ok",
                    })
    # демо-события
    events.append({"id": "demo-retake", "room": "Б-209-2", "group": "ИУ7-51",
                   "teacher": "Волков С.П.", "subject": "Базы данных", "kind": "retake",
                   "start": _dt(today, "18:00"), "end": _dt(today, "19:30"), "status": "ok"})
    events.append({"id": "demo-moved", "room": "Б-209-1", "group": "ИУ7-31",
                   "teacher": "Громова Н.И.", "subject": "Машинное обучение", "kind": "lab",
                   "start": _dt(today, "16:00"), "end": _dt(today, "17:30"), "status": "moved",
                   "moved_from": _dt(today - dt.timedelta(days=1), "10:15")})
    events.append({"id": "demo-cancel", "room": "Б-209-1", "group": "ИУ7-11",
                   "teacher": "Андреев А.А.", "subject": "Отменённое занятие", "kind": "lecture",
                   "start": _dt(today, "12:00"), "end": _dt(today, "13:35"), "status": "cancelled"})
    return {"events": events}