"""Grade calculations driven by per-school configurable rules (Decimal arithmetic, no float drift)."""
import json
from decimal import Decimal, ROUND_HALF_UP

DEFAULT_RULES = {
    "scale_min": 1, "scale_max": 10, "pass_mark": 5,
    "thesis_weight": 0.25,         # Romanian rule: (3*M + T) / 4  ->  thesis counts 1/4
    "semester_rounding": "nearest_int",   # nearest_int | two_decimals
    "annual_rounding": "nearest_int",
    "min_grades_for_average": 1,
    "edit_window_days": 7,         # teachers may edit own grades this long; admins always
    "teachers_can_delete": True,
    "parents_can_message_teachers": True,
    "students_can_message_teachers": True,
    "students_can_message_students": False,
}


def school_rules(school_row):
    r = dict(DEFAULT_RULES)
    try:
        r.update(json.loads(school_row["rules"] or "{}"))
    except (ValueError, TypeError):
        pass
    return r


def _d(x):
    return Decimal(str(x))


def _round(v, mode):
    if mode == "two_decimals":
        return v.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return v.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def semester_average(grades, rules, has_thesis):
    """grades: iterable of dicts with value, weight, kind. Returns dict or None when too few grades.

    raw    - unrounded mean of regular grades (2dp)
    final  - official figure after thesis + rounding
    """
    reg = [g for g in grades if g["kind"] != "thesis"]
    thesis = [g for g in grades if g["kind"] == "thesis"]
    if len(reg) < rules["min_grades_for_average"] or not reg:
        return None
    tw = sum(_d(g["weight"]) for g in reg)
    if tw == 0:
        return None
    mean = sum(_d(g["value"]) * _d(g["weight"]) for g in reg) / tw
    used_thesis = bool(has_thesis and thesis)
    if used_thesis:
        t = _d(thesis[-1]["value"])
        w = _d(rules["thesis_weight"])
        total = mean * (1 - w) + t * w
    else:
        total = mean
    final = _round(total, rules["semester_rounding"])
    return {"raw": float(mean.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)),
            "final": float(final), "n": len(reg), "thesis": used_thesis}


def annual_average(s1, s2, rules):
    """Annual average = mean of both semester finals. None until both exist."""
    if not s1 or not s2:
        return None
    v = (_d(s1["final"]) + _d(s2["final"])) / 2
    return float(_round(v, rules["annual_rounding"]))


def passed(value, rules):
    return value is not None and value >= rules["pass_mark"]


def valid_grade(value, rules):
    return isinstance(value, int) and rules["scale_min"] <= value <= rules["scale_max"]


def student_overview(rows, subjects, rules):
    """rows: grade rows for one student. subjects: dict id -> subject row.
    Returns {subject_id: {s1, s2, annual, grades:{1:[...],2:[...]}}} and overall mean of finals."""
    out = {}
    by = {}
    for r in rows:
        by.setdefault((r["subject_id"], r["semester"]), []).append(r)
    for sid, sub in subjects.items():
        s = {}
        for sem in (1, 2):
            gl = by.get((sid, sem), [])
            s[sem] = semester_average(gl, rules, bool(sub["has_thesis"]))
        out[sid] = {"s1": s[1], "s2": s[2], "annual": annual_average(s[1], s[2], rules),
                    "grades": {1: by.get((sid, 1), []), 2: by.get((sid, 2), [])}}
    return out


def overall(overview, sem=None):
    vals = []
    for o in overview.values():
        if sem == 1 and o["s1"]:
            vals.append(o["s1"]["final"])
        elif sem == 2 and o["s2"]:
            vals.append(o["s2"]["final"])
        elif sem is None:
            cur = o["s2"] or o["s1"]
            if cur:
                vals.append(cur["final"])
    return round(sum(vals) / len(vals), 2) if vals else None
