"""Student-facing pages. Parents see the same pages (read-only) for the child selected in the switcher."""
from datetime import timedelta

from flask import Blueprint, render_template, request, redirect, url_for, g, abort

from .db import q, ex, commit
from .security import role_required, viewed_student_id, audit
from .services import (student_grade_data, attendance_summary, upcoming_exams, homework_for_student)
from .grades import overall
from .util import today, student_class, save_upload, parse_date
from .notify import notify

bp = Blueprint("student", __name__)


def _ctx():
    sid = viewed_student_id()
    if not sid:
        abort(404)
    school = q("SELECT * FROM schools WHERE id=?", (g.user["school_id"],), one=True)
    return sid, school


@bp.route("/grades")
@role_required("student", "parent")
def grades():
    sid, school = _ctx()
    rules, rows, subs, ov, cls = student_grade_data(school, sid)
    sel = request.args.get("subject", type=int)
    series = []
    pick = [sel] if sel in subs else list(subs)
    for k in pick:
        pts = [{"x": r["date"], "y": r["value"]} for r in sorted(ov[k]["grades"][1] + ov[k]["grades"][2], key=lambda r: r["date"])]
        series.append({"name": subs[k]["name"], "color": subs[k]["color"], "points": pts})
    dist = {v: 0 for v in range(rules["scale_min"], rules["scale_max"] + 1)}
    for r in rows:
        dist[r["value"]] = dist.get(r["value"], 0) + 1
    obs = q("""SELECT o.*, u.first_name||' '||u.last_name teacher FROM observations o JOIN users u ON u.id=o.teacher_id
               WHERE o.school_id=? AND o.student_id=? ORDER BY o.date DESC LIMIT 10""", (school["id"], sid))
    return render_template("student/grades.html", rules=rules, rows=rows, subs=subs, ov=ov, sel=sel, series=series,
                           dist=[{"label": str(k), "value": v} for k, v in dist.items()], avg=overall(ov), obs=obs,
                           avg1=overall(ov, 1), avg2=overall(ov, 2))


@bp.route("/attendance")
@role_required("student", "parent")
def attendance():
    sid, school = _ctx()
    rows = q("""SELECT a.*, s.name subject FROM attendance a JOIN subjects s ON s.id=a.subject_id
                WHERE a.school_id=? AND a.student_id=? ORDER BY a.date DESC, a.period""", (school["id"], sid))
    by_month = {}
    for r in rows:
        by_month.setdefault(r["date"][:7], {"unexcused": 0, "excused": 0, "late": 0})[r["status"]] += 1
    chart = [{"label": k, "excused": v["excused"], "unexcused": v["unexcused"], "late": v["late"]} for k, v in sorted(by_month.items())]
    return render_template("student/attendance.html", rows=rows, summary=attendance_summary(school["id"], sid), bars=chart)


@bp.route("/homework")
@role_required("student", "parent")
def homework():
    sid, school = _ctx()
    cls = student_class(sid, school["id"])
    items = homework_for_student(school["id"], sid, cls["id"]) if cls else []
    return render_template("student/homework.html", items=items)


@bp.route("/homework/<int:hid>", methods=["GET", "POST"])
@role_required("student", "parent")
def homework_detail(hid):
    sid, school = _ctx()
    cls = student_class(sid, school["id"])
    h = q("""SELECT h.*, s.name subject, s.color, u.first_name||' '||u.last_name teacher, f.name file_name
             FROM homework h JOIN subjects s ON s.id=h.subject_id JOIN users u ON u.id=h.teacher_id
             LEFT JOIN files f ON f.id=h.file_id WHERE h.id=? AND h.school_id=?""", (hid, school["id"]), one=True)
    if not h or not cls or h["class_id"] != cls["id"]:
        abort(404)
    sub = q("""SELECT sb.*, f.name file_name FROM submissions sb LEFT JOIN files f ON f.id=sb.file_id
               WHERE sb.homework_id=? AND sb.student_id=?""", (hid, sid), one=True)
    err = None
    if request.method == "POST":
        if g.user["role"] != "student":
            abort(403)  # parents are read-only
        if sub and sub["status"] == "graded":
            abort(400)
        text = request.form.get("text", "").strip()[:5000]
        try:
            fid = save_upload(request.files.get("file"), g.user)
        except ValueError as e:
            err = str(e)
            fid = None
        if not err:
            if not text and not fid and not (sub and sub["file_id"]):
                err = "empty_submission"
            else:
                if sub:
                    ex("UPDATE submissions SET text=?, file_id=COALESCE(?,file_id), submitted_at=datetime('now') WHERE id=?", (text, fid, sub["id"]))
                    sid_ = sub["id"]
                else:
                    sid_ = ex("INSERT INTO submissions(school_id,homework_id,student_id,text,file_id) VALUES(?,?,?,?,?)", (school["id"], hid, sid, text, fid))
                audit("homework_submit", "submission", sid_, {"homework_id": hid})
                notify([h["teacher_id"]], "homework", f"{g.user['first_name']} {g.user['last_name']}: {h['title']}", h["subject"],
                       url_for("teacher.homework_review", hid=hid), dedupe=f"sub:{hid}:{sid}", school_id=school["id"])
                commit()
                return redirect(url_for("student.homework_detail", hid=hid))
    return render_template("student/homework_detail.html", h=h, sub=sub, err=err, late=(sub and sub["submitted_at"][:10] > h["due_date"]))


@bp.route("/exams")
@role_required("student", "parent")
def exams():
    sid, school = _ctx()
    cls = student_class(sid, school["id"])
    rows = q("""SELECT e.*, s.name subject, s.color, u.first_name||' '||u.last_name teacher FROM exams e
                JOIN subjects s ON s.id=e.subject_id JOIN users u ON u.id=e.teacher_id
                WHERE e.school_id=? AND e.class_id=? ORDER BY e.date""", (school["id"], cls["id"])) if cls else []
    t0 = today().isoformat()
    return render_template("student/exams.html", upcoming=[r for r in rows if r["date"] >= t0], past=[r for r in rows if r["date"] < t0][::-1])


@bp.route("/materials")
@role_required("student", "parent")
def materials():
    sid, school = _ctx()
    cls = student_class(sid, school["id"])
    rows = q("""SELECT m.*, s.name subject, s.color, f.name file_name, f.size, u.first_name||' '||u.last_name teacher
                FROM materials m JOIN subjects s ON s.id=m.subject_id JOIN users u ON u.id=m.teacher_id
                LEFT JOIN files f ON f.id=m.file_id WHERE m.school_id=? AND m.class_id=? ORDER BY m.id DESC""",
             (school["id"], cls["id"])) if cls else []
    return render_template("student/materials.html", rows=rows)


@bp.route("/statistics")
@role_required("student", "parent")
def stats():
    sid, school = _ctx()
    rules, rows, subs, ov, cls = student_grade_data(school, sid)
    subj_bars = [{"label": subs[k]["name"], "s1": (v["s1"] or {}).get("final"), "s2": (v["s2"] or {}).get("final"), "color": subs[k]["color"]} for k, v in ov.items()]
    by = {}
    for r in rows:
        by.setdefault(r["date"][:7], []).append(r["value"])
    trend = [{"label": k, "value": round(sum(v) / len(v), 2)} for k, v in sorted(by.items())]
    att = q("SELECT substr(date,1,7) m, COUNT(*) c FROM attendance WHERE school_id=? AND student_id=? GROUP BY m ORDER BY m", (school["id"], sid))
    # class position: percentile of overall mean among classmates (own data only is shown, no names)
    rank = None
    if cls:
        means = q("""SELECT student_id, AVG(value) a FROM grades WHERE school_id=? AND class_id=? AND deleted=0 AND kind!='thesis'
                     GROUP BY student_id""", (school["id"], cls["id"]))
        me = next((m["a"] for m in means if m["student_id"] == sid), None)
        if me is not None and len(means) > 1:
            rank = round(100 * sum(1 for m in means if m["a"] <= me) / len(means))
    return render_template("student/stats.html", subj_bars=subj_bars, trend=trend, att=[{"label": r["m"], "value": r["c"]} for r in att],
                           avg1=overall(ov, 1), avg2=overall(ov, 2), avg=overall(ov), rank=rank, summary=attendance_summary(school["id"], sid))


@bp.route("/achievements")
@role_required("student", "parent")
def achievements():
    sid, school = _ctx()
    rules, rows, subs, ov, cls = student_grade_data(school, sid)
    vals = [r["value"] for r in sorted(rows, key=lambda r: (r["date"], r["id"]))]
    streak = best = 0
    for v in vals:
        streak = streak + 1 if v >= 9 else 0
        best = max(best, streak)
    since = (today() - timedelta(days=30)).isoformat()
    recent_abs = q("SELECT COUNT(*) c FROM attendance WHERE student_id=? AND date>=? AND status!='excused'", (sid, since), one=True)["c"]
    ontime = q("""SELECT COUNT(*) c FROM submissions s JOIN homework h ON h.id=s.homework_id
                  WHERE s.student_id=? AND substr(s.submitted_at,1,10)<=h.due_date""", (sid,), one=True)["c"]
    a = overall(ov)
    s1, s2 = overall(ov, 1), overall(ov, 2)
    top = max(vals) if vals else 0
    badges = [
        ("ach_top", "star", 1 if top == rules["scale_max"] else 0, 1),
        ("ach_streak", "flame", min(best, 3), 3),
        ("ach_attend", "check", 1 if (recent_abs == 0 and rows) else 0, 1),
        ("ach_homework", "book", min(ontime, 5), 5),
        ("ach_improve", "trend", 1 if (s1 and s2 and s2 > s1) else 0, 1),
        ("ach_honor", "trophy", 1 if (a and a >= 9) else 0, 1),
    ]
    return render_template("student/achievements.html", badges=badges, avg=a)


@bp.route("/summary")
@role_required("student", "parent")
def summary():
    sid, school = _ctx()
    t0 = today()
    wk = (t0 - timedelta(days=7)).isoformat()
    grades_ = q("""SELECT g.*, s.name subject FROM grades g JOIN subjects s ON s.id=g.subject_id
                   WHERE g.student_id=? AND g.deleted=0 AND g.date>=? ORDER BY g.date DESC""", (sid, wk))
    abs_ = q("SELECT a.*, s.name subject FROM attendance a JOIN subjects s ON s.id=a.subject_id WHERE a.student_id=? AND a.date>=? ORDER BY a.date", (sid, wk))
    cls = student_class(sid, school["id"])
    ahead = (t0 + timedelta(days=7)).isoformat()
    hw = [h for h in homework_for_student(school["id"], sid, cls["id"], only_pending=True) if h["due_date"] <= ahead] if cls else []
    ex_ = upcoming_exams(school["id"], cls["id"], days=7) if cls else []
    wavg = round(sum(r["value"] for r in grades_) / len(grades_), 2) if grades_ else None
    return render_template("student/summary.html", grades=grades_, absences=abs_, hw=hw, exams=ex_, wavg=wavg)


@bp.route("/documents")
@role_required("student", "parent")
def documents():
    sid, school = _ctx()
    role = g.user["role"]
    rows = q("""SELECT d.*, f.name file_name FROM documents d JOIN files f ON f.id=d.file_id
                WHERE d.school_id=? AND (d.student_id=? OR (d.student_id IS NULL AND d.audience IN ('all',?)))
                ORDER BY d.id DESC""", (school["id"], sid, role + "s"))
    return render_template("student/documents.html", rows=rows)
