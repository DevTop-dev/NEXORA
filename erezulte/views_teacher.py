from datetime import timedelta, date as ddate

from flask import Blueprint, render_template, request, redirect, url_for, g, abort, jsonify

from .db import q, ex, commit
from .security import role_required, audit, teaches, can_view_student, class_in_school, homeroom_classes
from .grades import school_rules, valid_grade, semester_average, annual_average, student_overview
from .services import day_lessons_teacher, student_grade_data
from .notify import notify, parents_of
from .util import today, parse_date, semester_for, active_year, save_upload

bp = Blueprint("teacher", __name__, url_prefix="/teacher")
T = ("teacher", "admin")


def _school():
    return q("SELECT * FROM schools WHERE id=?", (g.user["school_id"],), one=True)


def _my_class(cid):
    c = class_in_school(cid, g.user["school_id"])
    if not c:
        abort(404)
    if g.user["role"] == "teacher" and not (q("SELECT 1 FROM teaching WHERE class_id=? AND teacher_id=?", (cid, g.user["id"]), one=True)
                                            or c["homeroom_teacher_id"] == g.user["id"]):
        abort(403)
    return c


def _my_subjects(cid):
    if g.user["role"] == "admin":
        return q("SELECT s.* FROM teaching t JOIN subjects s ON s.id=t.subject_id WHERE t.class_id=? ORDER BY s.name", (cid,))
    return q("SELECT s.* FROM teaching t JOIN subjects s ON s.id=t.subject_id WHERE t.class_id=? AND t.teacher_id=? ORDER BY s.name", (cid, g.user["id"]))


def _class_students(cid):
    return q("""SELECT u.* FROM enrollments e JOIN users u ON u.id=e.student_id WHERE e.class_id=? AND u.active=1
                ORDER BY u.last_name, u.first_name""", (cid,))


def _need_teach(cid, subject_id):
    if g.user["role"] == "admin":
        if not q("SELECT 1 FROM teaching WHERE class_id=? AND subject_id=? AND school_id=?", (cid, subject_id, g.user["school_id"]), one=True):
            abort(403)
        return
    if not teaches(g.user, cid, subject_id):
        abort(403)


def _notify_student(student_id, kind, title, body, link, dedupe, school_id):
    notify([student_id] + parents_of(student_id), kind, title, body, link, dedupe=dedupe, school_id=school_id)


# ------------------------------------------------------------------ classes
@bp.route("/classes")
@role_required("teacher")
def classes():
    rows = q("""SELECT c.id, c.name, c.homeroom_teacher_id=? homeroom, COUNT(DISTINCT e.student_id) n,
                GROUP_CONCAT(DISTINCT CASE WHEN t.teacher_id=? THEN s.name END) subjects
                FROM classes c LEFT JOIN teaching t ON t.class_id=c.id LEFT JOIN subjects s ON s.id=t.subject_id
                LEFT JOIN enrollments e ON e.class_id=c.id
                WHERE c.school_id=? AND (t.teacher_id=? OR c.homeroom_teacher_id=?) GROUP BY c.id ORDER BY c.name""",
             (g.user["id"], g.user["id"], g.user["school_id"], g.user["id"], g.user["id"]))
    return render_template("teacher/classes.html", rows=rows)


@bp.route("/class/<int:cid>")
@role_required("teacher", "admin")
def class_view(cid):
    c = _my_class(cid)
    subs = _my_subjects(cid)
    students = _class_students(cid)
    stats = {r["student_id"]: r for r in q("""SELECT student_id, ROUND(AVG(value),2) avg, COUNT(*) n FROM grades
                                              WHERE class_id=? AND deleted=0 AND kind!='thesis' GROUP BY student_id""", (cid,))}
    absn = {r["student_id"]: r["n"] for r in q("SELECT student_id, COUNT(*) n FROM attendance WHERE class_id=? AND status!='excused' GROUP BY student_id", (cid,))}
    return render_template("teacher/class.html", c=c, subs=subs, students=students, stats=stats, absn=absn)


# ------------------------------------------------------------------ gradebook
@bp.route("/class/<int:cid>/gradebook")
@role_required("teacher", "admin")
def gradebook(cid):
    c = _my_class(cid)
    subs = _my_subjects(cid)
    sel = request.args.get("subject", type=int) or (subs[0]["id"] if subs else None)
    sub = next((s for s in subs if s["id"] == sel), None)
    if not sub:
        abort(403)
    school = _school()
    rules = school_rules(school)
    students = _class_students(cid)
    grades = q("""SELECT * FROM grades WHERE class_id=? AND subject_id=? AND deleted=0 ORDER BY date, id""", (cid, sel))
    by = {}
    for g_ in grades:
        by.setdefault(g_["student_id"], {1: [], 2: []})[g_["semester"]].append(g_)
    table = []
    for s in students:
        gs = by.get(s["id"], {1: [], 2: []})
        s1 = semester_average(gs[1], rules, bool(sub["has_thesis"]))
        s2 = semester_average(gs[2], rules, bool(sub["has_thesis"]))
        table.append({"s": s, "g1": gs[1], "g2": gs[2], "s1": s1, "s2": s2, "annual": annual_average(s1, s2, rules)})
    sem = request.args.get("sem", type=int) or semester_for(today().isoformat(), active_year(g.user["school_id"]))
    window = rules["edit_window_days"]
    cutoff = (today() - timedelta(days=window)).isoformat()
    return render_template("teacher/gradebook.html", c=c, subs=subs, sub=sub, table=table, rules=rules, sem=sem, cutoff=cutoff,
                           kinds=["oral", "written", "test", "thesis", "homework", "project"], dist=_dist(grades, rules))


def _dist(grades, rules):
    d = {v: 0 for v in range(rules["scale_min"], rules["scale_max"] + 1)}
    for g_ in grades:
        d[g_["value"]] = d.get(g_["value"], 0) + 1
    return [{"label": str(k), "value": v} for k, v in d.items()]


def _parse_grade_form(rules):
    try:
        value = int(request.form.get("value", ""))
        weight = float(request.form.get("weight", "1") or 1)
    except ValueError:
        abort(400)
    kind = request.form.get("kind", "")
    d = parse_date(request.form.get("date"), today())
    if kind not in ("oral", "written", "test", "thesis", "homework", "project") or not valid_grade(value, rules) or not (0.25 <= weight <= 5):
        abort(400)
    if d > today():
        abort(400)
    return value, weight, kind, d


@bp.route("/grades/add", methods=["POST"])
@role_required("teacher", "admin")
def grade_add():
    school = _school()
    rules = school_rules(school)
    cid, subj, stu = (request.form.get(k, type=int) for k in ("class_id", "subject_id", "student_id"))
    if not (cid and subj and stu):
        abort(400)
    _my_class(cid)
    _need_teach(cid, subj)
    if not q("SELECT 1 FROM enrollments e JOIN users u ON u.id=e.student_id WHERE e.class_id=? AND e.student_id=? AND u.school_id=?",
             (cid, stu, school["id"]), one=True):
        abort(403)
    value, weight, kind, d = _parse_grade_form(rules)
    year = active_year(school["id"])
    if not year or not (year["start_date"] <= d.isoformat() <= year["end_date"]):
        abort(400)
    comment = request.form.get("comment", "").strip()[:300]
    sem = semester_for(d.isoformat(), year)
    if kind == "thesis":
        sub = q("SELECT has_thesis FROM subjects WHERE id=?", (subj,), one=True)
        if not sub["has_thesis"]:
            abort(400)
    gid = ex("""INSERT INTO grades(school_id,student_id,class_id,subject_id,teacher_id,kind,value,weight,date,semester,comment)
                VALUES(?,?,?,?,?,?,?,?,?,?,?)""", (school["id"], stu, cid, subj, g.user["id"], kind, value, weight, d.isoformat(), sem, comment))
    audit("grade_create", "grade", gid, {"student_id": stu, "subject_id": subj, "value": value, "kind": kind, "weight": weight, "date": d.isoformat()})
    subj_name = q("SELECT name FROM subjects WHERE id=?", (subj,), one=True)["name"]
    _notify_student(stu, "grade", f"{subj_name}: {value}", comment, url_for("student.grades", subject=subj), f"grade:{gid}", school["id"])
    commit()
    return _back(request.form.get("next"), url_for("teacher.gradebook", cid=cid, subject=subj))


def _editable(grade, rules):
    """Teachers: own grades only, inside the edit window. Admins: always (still audited)."""
    if g.user["role"] == "admin":
        return True
    if grade["teacher_id"] != g.user["id"] or not teaches(g.user, grade["class_id"], grade["subject_id"]):
        return False
    return grade["date"] >= (today() - timedelta(days=rules["edit_window_days"])).isoformat() or \
        grade["created_at"][:10] >= (today() - timedelta(days=rules["edit_window_days"])).isoformat()


@bp.route("/grades/<int:gid>/edit", methods=["POST"])
@role_required("teacher", "admin")
def grade_edit(gid):
    school = _school()
    rules = school_rules(school)
    gr = q("SELECT * FROM grades WHERE id=? AND school_id=? AND deleted=0", (gid, school["id"]), one=True)
    if not gr:
        abort(404)
    if not _editable(gr, rules):
        abort(403)
    value, weight, kind, d = _parse_grade_form(rules)
    year = active_year(school["id"])
    if not (year["start_date"] <= d.isoformat() <= year["end_date"]):
        abort(400)
    comment = request.form.get("comment", "").strip()[:300]
    before = {k: gr[k] for k in ("value", "weight", "kind", "date", "comment")}
    after = {"value": value, "weight": weight, "kind": kind, "date": d.isoformat(), "comment": comment}
    if before != after:
        ex("""UPDATE grades SET value=?,weight=?,kind=?,date=?,semester=?,comment=?,updated_at=datetime('now') WHERE id=?""",
           (value, weight, kind, d.isoformat(), semester_for(d.isoformat(), year), comment, gid))
        audit("grade_update", "grade", gid, {"student_id": gr["student_id"], "before": before, "after": after})
        subj = q("SELECT name FROM subjects WHERE id=?", (gr["subject_id"],), one=True)["name"]
        _notify_student(gr["student_id"], "grade", f"{subj}: {before['value']} → {value}", comment,
                        url_for("student.grades", subject=gr["subject_id"]), f"grade-edit:{gid}:{value}:{kind}:{d.isoformat()}", school["id"])
    commit()
    return _back(request.form.get("next"), url_for("teacher.gradebook", cid=gr["class_id"], subject=gr["subject_id"]))


@bp.route("/grades/<int:gid>/delete", methods=["POST"])
@role_required("teacher", "admin")
def grade_delete(gid):
    school = _school()
    rules = school_rules(school)
    gr = q("SELECT * FROM grades WHERE id=? AND school_id=? AND deleted=0", (gid, school["id"]), one=True)
    if not gr:
        abort(404)
    if g.user["role"] == "teacher" and not rules["teachers_can_delete"]:
        abort(403)
    if not _editable(gr, rules):
        abort(403)
    ex("UPDATE grades SET deleted=1, updated_at=datetime('now') WHERE id=?", (gid,))
    audit("grade_delete", "grade", gid, {k: gr[k] for k in ("student_id", "subject_id", "value", "kind", "date")})
    commit()
    return _back(request.form.get("next"), url_for("teacher.gradebook", cid=gr["class_id"], subject=gr["subject_id"]))


def _back(nxt, default):
    return redirect(nxt if nxt and nxt.startswith("/") and not nxt.startswith("//") else default)


# ------------------------------------------------------------------ attendance
@bp.route("/attendance", methods=["GET", "POST"])
@role_required("teacher", "admin")
def attendance():
    u = g.user
    my_classes = q("""SELECT DISTINCT c.id, c.name FROM classes c JOIN teaching t ON t.class_id=c.id
                      WHERE c.school_id=? AND t.teacher_id=? ORDER BY c.name""", (u["school_id"], u["id"])) if u["role"] == "teacher" else \
        q("SELECT id,name FROM classes WHERE school_id=? ORDER BY name", (u["school_id"],))
    cid = request.values.get("class_id", type=int)
    d = parse_date(request.values.get("date"), today())
    period = request.values.get("period", 1, type=int)
    subj = request.values.get("subject_id", type=int)
    if request.method == "POST":
        c = _my_class(cid)
        _need_teach(cid, subj)
        if d > today() or not (1 <= period <= 12):
            abort(400)
        students = {s["id"]: s for s in _class_students(cid)}
        hr = c["homeroom_teacher_id"] == u["id"] or u["role"] == "admin"
        changed = 0
        for sid_, s in students.items():
            status = request.form.get(f"st_{sid_}", "present")
            if status not in ("present", "unexcused", "excused", "late"):
                abort(400)
            cur = q("SELECT * FROM attendance WHERE student_id=? AND date=? AND period=?", (sid_, d.isoformat(), period), one=True)
            if status == "present":
                if cur and cur["class_id"] == cid:
                    ex("DELETE FROM attendance WHERE id=?", (cur["id"],))
                    audit("attendance_remove", "attendance", cur["id"], {"student_id": sid_, "date": d.isoformat(), "period": period})
                    changed += 1
                continue
            note = request.form.get(f"note_{sid_}", "").strip()[:200]
            if cur:
                if cur["status"] == status and cur["note"] == note:
                    continue
                if status == "excused" and not hr and cur["created_by"] != u["id"]:
                    continue  # only the homeroom teacher / admin may excuse other teachers' absences
                ex("UPDATE attendance SET status=?, note=?, subject_id=? WHERE id=?", (status, note, subj, cur["id"]))
                audit("attendance_update", "attendance", cur["id"], {"student_id": sid_, "before": cur["status"], "after": status, "date": d.isoformat()})
            else:
                if status == "excused" and not hr:
                    status = "unexcused"  # excusing is a homeroom decision
                aid = ex("""INSERT INTO attendance(school_id,student_id,class_id,subject_id,date,period,status,note,created_by)
                            VALUES(?,?,?,?,?,?,?,?,?)""", (u["school_id"], sid_, cid, subj, d.isoformat(), period, status, note, u["id"]))
                audit("attendance_create", "attendance", aid, {"student_id": sid_, "status": status, "date": d.isoformat(), "period": period})
                _notify_student(sid_, "absence", f"{q('SELECT name FROM subjects WHERE id=?', (subj,), one=True)['name']} - {status}", d.isoformat(),
                                url_for("student.attendance"), f"att:{sid_}:{d.isoformat()}:{period}", u["school_id"])
            changed += 1
        commit()
        return redirect(url_for("teacher.attendance", class_id=cid, subject_id=subj, date=d.isoformat(), period=period, saved=changed))
    students, subs, marks = [], [], {}
    if cid:
        _my_class(cid)
        subs = _my_subjects(cid)
        subj = subj or (subs[0]["id"] if subs else None)
        students = _class_students(cid)
        marks = {r["student_id"]: r for r in q("SELECT * FROM attendance WHERE class_id=? AND date=? AND period=?", (cid, d.isoformat(), period))}
    today_lessons = day_lessons_teacher(u["school_id"], u["id"], today()) if u["role"] == "teacher" else []
    return render_template("teacher/attendance.html", my_classes=my_classes, cid=cid, d=d, period=period, subj=subj, subs=subs,
                           students=students, marks=marks, today_lessons=today_lessons, saved=request.args.get("saved"))


# ------------------------------------------------------------------ student detail
@bp.route("/student/<int:sid>", methods=["GET", "POST"])
@role_required("teacher", "admin")
def student(sid):
    if not can_view_student(g.user, sid):
        abort(403)
    school = _school()
    st = q("SELECT * FROM users WHERE id=?", (sid,), one=True)
    if request.method == "POST":  # conduct observation
        text = request.form.get("text", "").strip()
        kind = request.form.get("kind")
        if not text or kind not in ("positive", "negative", "neutral"):
            abort(400)
        oid = ex("INSERT INTO observations(school_id,student_id,teacher_id,kind,text,date) VALUES(?,?,?,?,?,?)",
                 (school["id"], sid, g.user["id"], kind, text[:500], today().isoformat()))
        audit("observation_create", "observation", oid, {"student_id": sid, "kind": kind})
        _notify_student(sid, "grade", "Observație / Observation" if kind != "positive" else "Observație pozitivă", text[:140],
                        url_for("student.grades"), f"obs:{oid}", school["id"])
        commit()
        return redirect(url_for("teacher.student", sid=sid))
    rules, rows, subs, ov, cls = student_grade_data(school, sid)
    if g.user["role"] == "teacher" and not (cls and cls["homeroom_teacher_id"] == g.user["id"]):
        mine = {r["subject_id"] for r in q("SELECT subject_id FROM teaching WHERE teacher_id=? AND class_id=?", (g.user["id"], cls["id"]))}
        subs = {k: v for k, v in subs.items() if k in mine}
        ov = {k: v for k, v in ov.items() if k in mine}
        rows = [r for r in rows if r["subject_id"] in mine]
    att = q("""SELECT a.*, s.name subject FROM attendance a JOIN subjects s ON s.id=a.subject_id WHERE a.student_id=? ORDER BY a.date DESC LIMIT 30""", (sid,))
    obs = q("""SELECT o.*, u.first_name||' '||u.last_name teacher FROM observations o JOIN users u ON u.id=o.teacher_id
               WHERE o.student_id=? ORDER BY o.date DESC, o.id DESC LIMIT 20""", (sid,))
    series = []
    for k in subs:
        pts = [{"x": r["date"], "y": r["value"]} for r in sorted(ov[k]["grades"][1] + ov[k]["grades"][2], key=lambda r: r["date"])]
        series.append({"name": subs[k]["name"], "color": subs[k]["color"], "points": pts})
    return render_template("teacher/student.html", st=st, cls=cls, ov=ov, subs=subs, att=att, obs=obs, series=series, rules=rules)


# ------------------------------------------------------------------ homework
@bp.route("/homework", methods=["GET", "POST"])
@role_required("teacher")
def homework():
    u = g.user
    if request.method == "POST":
        cid, subj = request.form.get("class_id", type=int), request.form.get("subject_id", type=int)
        title = request.form.get("title", "").strip()[:200]
        due = parse_date(request.form.get("due_date"))
        if not (cid and subj and title and due) or due < today():
            abort(400)
        _my_class(cid)
        _need_teach(cid, subj)
        try:
            fid = save_upload(request.files.get("file"), u)
        except ValueError as e:
            abort(400, str(e))
        hid = ex("INSERT INTO homework(school_id,class_id,subject_id,teacher_id,title,description,due_date,file_id) VALUES(?,?,?,?,?,?,?,?)",
                 (u["school_id"], cid, subj, u["id"], title, request.form.get("description", "").strip()[:4000], due.isoformat(), fid))
        audit("homework_create", "homework", hid, {"class_id": cid, "title": title, "due": due.isoformat()})
        stu = [r["student_id"] for r in q("SELECT student_id FROM enrollments WHERE class_id=?", (cid,))]
        ids = stu + [p["parent_id"] for p in q(f"SELECT parent_id FROM parent_links WHERE student_id IN ({','.join('?' * len(stu)) or 'NULL'})", stu)]
        notify(ids, "homework", title, q("SELECT name FROM subjects WHERE id=?", (subj,), one=True)["name"] + " · " + due.isoformat(),
               url_for("student.homework_detail", hid=hid), dedupe=f"hw:{hid}", school_id=u["school_id"])
        commit()
        return redirect(url_for("teacher.homework"))
    rows = q("""SELECT h.*, s.name subject, s.color, c.name class_name,
                (SELECT COUNT(*) FROM submissions WHERE homework_id=h.id) subs,
                (SELECT COUNT(*) FROM submissions WHERE homework_id=h.id AND status='submitted') to_grade,
                (SELECT COUNT(*) FROM enrollments WHERE class_id=h.class_id) total
                FROM homework h JOIN subjects s ON s.id=h.subject_id JOIN classes c ON c.id=h.class_id
                WHERE h.teacher_id=? ORDER BY h.due_date DESC LIMIT 100""", (u["id"],))
    opts = q("""SELECT t.class_id, t.subject_id, c.name cn, s.name sn FROM teaching t JOIN classes c ON c.id=t.class_id
                JOIN subjects s ON s.id=t.subject_id WHERE t.teacher_id=? ORDER BY c.name, s.name""", (u["id"],))
    return render_template("teacher/homework.html", rows=rows, opts=opts)


@bp.route("/homework/<int:hid>", methods=["GET", "POST"])
@role_required("teacher")
def homework_review(hid):
    u = g.user
    h = q("""SELECT h.*, s.name subject, c.name class_name FROM homework h JOIN subjects s ON s.id=h.subject_id
             JOIN classes c ON c.id=h.class_id WHERE h.id=? AND h.school_id=?""", (hid, u["school_id"]), one=True)
    if not h or h["teacher_id"] != u["id"]:
        abort(404)
    if request.method == "POST":
        sub = q("SELECT * FROM submissions WHERE id=? AND homework_id=?", (request.form.get("sub_id", type=int), hid), one=True)
        if not sub:
            abort(404)
        rules = school_rules(_school())
        grade = request.form.get("grade", type=int)
        if grade is not None and not valid_grade(grade, rules):
            abort(400)
        fb = request.form.get("feedback", "").strip()[:2000]
        ex("UPDATE submissions SET grade=?, feedback=?, status=? WHERE id=?", (grade, fb, "graded" if grade is not None else "returned", sub["id"]))
        audit("submission_grade", "submission", sub["id"], {"student_id": sub["student_id"], "grade": grade})
        if grade is not None and request.form.get("to_gradebook"):
            year = active_year(u["school_id"])
            already = q("SELECT 1 FROM grades WHERE student_id=? AND subject_id=? AND kind='homework' AND comment=? AND deleted=0",
                        (sub["student_id"], h["subject_id"], f"#hw{hid}"), one=True)
            if not already:
                gid = ex("""INSERT INTO grades(school_id,student_id,class_id,subject_id,teacher_id,kind,value,weight,date,semester,comment)
                            VALUES(?,?,?,?,?,'homework',?,1,?,?,?)""", (u["school_id"], sub["student_id"], h["class_id"], h["subject_id"], u["id"], grade,
                                                                         today().isoformat(), semester_for(today().isoformat(), year), f"#hw{hid}"))
                audit("grade_create", "grade", gid, {"student_id": sub["student_id"], "value": grade, "kind": "homework", "from_homework": hid})
        _notify_student(sub["student_id"], "homework", f"{h['title']}: " + (str(grade) if grade is not None else "feedback"), fb[:140],
                        url_for("student.homework_detail", hid=hid), f"hwgrade:{sub['id']}:{grade}", u["school_id"])
        commit()
        return redirect(url_for("teacher.homework_review", hid=hid))
    students = _class_students(h["class_id"])
    subs = {r["student_id"]: r for r in q("""SELECT sb.*, f.name file_name FROM submissions sb LEFT JOIN files f ON f.id=sb.file_id
                                             WHERE sb.homework_id=?""", (hid,))}
    return render_template("teacher/homework_review.html", h=h, students=students, subs=subs)


@bp.route("/homework/<int:hid>/delete", methods=["POST"])
@role_required("teacher")
def homework_delete(hid):
    h = q("SELECT * FROM homework WHERE id=? AND school_id=? AND teacher_id=?", (hid, g.user["school_id"], g.user["id"]), one=True)
    if not h:
        abort(404)
    ex("DELETE FROM homework WHERE id=?", (hid,))
    audit("homework_delete", "homework", hid, {"title": h["title"]})
    commit()
    return redirect(url_for("teacher.homework"))


# ------------------------------------------------------------------ exams
@bp.route("/exams", methods=["GET", "POST"])
@role_required("teacher")
def exams():
    u = g.user
    err = None
    if request.method == "POST":
        cid, subj = request.form.get("class_id", type=int), request.form.get("subject_id", type=int)
        title = request.form.get("title", "").strip()[:200]
        d = parse_date(request.form.get("date"))
        kind = request.form.get("kind", "test")
        if not (cid and subj and title and d) or d < today() or kind not in ("test", "thesis", "oral", "quiz"):
            abort(400)
        _my_class(cid)
        _need_teach(cid, subj)
        if d.weekday() > 4:
            err = "exam_weekend"
        elif q("SELECT 1 FROM exams WHERE class_id=? AND date=? AND kind IN ('test','thesis')", (cid, d.isoformat()), one=True) and kind in ("test", "thesis"):
            err = "exam_conflict"  # at most one written test per class and day
        if not err:
            eid = ex("INSERT INTO exams(school_id,class_id,subject_id,teacher_id,title,date,kind,note) VALUES(?,?,?,?,?,?,?,?)",
                     (u["school_id"], cid, subj, u["id"], title, d.isoformat(), kind, request.form.get("note", "").strip()[:500]))
            audit("exam_create", "exam", eid, {"class_id": cid, "date": d.isoformat(), "title": title})
            stu = [r["student_id"] for r in q("SELECT student_id FROM enrollments WHERE class_id=?", (cid,))]
            ids = stu + [p["parent_id"] for p in q(f"SELECT parent_id FROM parent_links WHERE student_id IN ({','.join('?' * len(stu)) or 'NULL'})", stu)]
            notify(ids, "exam", title, d.isoformat(), url_for("student.exams"), dedupe=f"exam:{eid}", school_id=u["school_id"])
            commit()
            return redirect(url_for("teacher.exams"))
    rows = q("""SELECT e.*, s.name subject, s.color, c.name class_name FROM exams e JOIN subjects s ON s.id=e.subject_id
                JOIN classes c ON c.id=e.class_id WHERE e.teacher_id=? ORDER BY e.date DESC LIMIT 100""", (u["id"],))
    opts = q("""SELECT t.class_id, t.subject_id, c.name cn, s.name sn FROM teaching t JOIN classes c ON c.id=t.class_id
                JOIN subjects s ON s.id=t.subject_id WHERE t.teacher_id=? ORDER BY c.name, s.name""", (u["id"],))
    return render_template("teacher/exams.html", rows=rows, opts=opts, err=err)


@bp.route("/exams/<int:eid>/delete", methods=["POST"])
@role_required("teacher")
def exam_delete(eid):
    e = q("SELECT * FROM exams WHERE id=? AND school_id=? AND teacher_id=?", (eid, g.user["school_id"], g.user["id"]), one=True)
    if not e:
        abort(404)
    ex("DELETE FROM exams WHERE id=?", (eid,))
    audit("exam_delete", "exam", eid, {"title": e["title"], "date": e["date"]})
    commit()
    return redirect(url_for("teacher.exams"))


# ------------------------------------------------------------------ materials
@bp.route("/materials", methods=["GET", "POST"])
@role_required("teacher")
def materials():
    u = g.user
    if request.method == "POST":
        cid, subj = request.form.get("class_id", type=int), request.form.get("subject_id", type=int)
        title = request.form.get("title", "").strip()[:200]
        if not (cid and subj and title):
            abort(400)
        _need_teach(cid, subj)
        try:
            fid = save_upload(request.files.get("file"), u)
        except ValueError as e:
            abort(400, str(e))
        mid = ex("INSERT INTO materials(school_id,class_id,subject_id,teacher_id,title,description,file_id) VALUES(?,?,?,?,?,?,?)",
                 (u["school_id"], cid, subj, u["id"], title, request.form.get("description", "").strip()[:1000], fid))
        audit("material_create", "material", mid, {"class_id": cid, "title": title})
        commit()
        return redirect(url_for("teacher.materials"))
    rows = q("""SELECT m.*, s.name subject, c.name class_name, f.name file_name FROM materials m JOIN subjects s ON s.id=m.subject_id
                JOIN classes c ON c.id=m.class_id LEFT JOIN files f ON f.id=m.file_id WHERE m.teacher_id=? ORDER BY m.id DESC""", (u["id"],))
    opts = q("""SELECT t.class_id, t.subject_id, c.name cn, s.name sn FROM teaching t JOIN classes c ON c.id=t.class_id
                JOIN subjects s ON s.id=t.subject_id WHERE t.teacher_id=? ORDER BY c.name, s.name""", (u["id"],))
    return render_template("teacher/materials.html", rows=rows, opts=opts)


@bp.route("/materials/<int:mid>/delete", methods=["POST"])
@role_required("teacher")
def material_delete(mid):
    m = q("SELECT * FROM materials WHERE id=? AND school_id=? AND teacher_id=?", (mid, g.user["school_id"], g.user["id"]), one=True)
    if not m:
        abort(404)
    ex("DELETE FROM materials WHERE id=?", (mid,))
    audit("material_delete", "material", mid, {"title": m["title"]})
    commit()
    return redirect(url_for("teacher.materials"))


# ------------------------------------------------------------------ class statistics
@bp.route("/class/<int:cid>/stats")
@role_required("teacher", "admin")
def class_stats(cid):
    c = _my_class(cid)
    subs = _my_subjects(cid)
    sel = request.args.get("subject", type=int) or (subs[0]["id"] if subs else None)
    if not any(s["id"] == sel for s in subs):
        abort(403)
    rules = school_rules(_school())
    grades = q("SELECT * FROM grades WHERE class_id=? AND subject_id=? AND deleted=0", (cid, sel))
    students = _class_students(cid)
    per = []
    for s in students:
        gs = [x for x in grades if x["student_id"] == s["id"]]
        sub = q("SELECT * FROM subjects WHERE id=?", (sel,), one=True)
        a = semester_average([x for x in gs if x["semester"] == (semester_for(today().isoformat(), active_year(g.user["school_id"])))], rules, bool(sub["has_thesis"]))
        per.append({"s": s, "avg": a["final"] if a else None, "n": len(gs)})
    vals = [p["avg"] for p in per if p["avg"] is not None]
    att = q("""SELECT substr(date,1,7) m, COUNT(*) c FROM attendance WHERE class_id=? AND subject_id=? GROUP BY m ORDER BY m""", (cid, sel))
    trend = q("SELECT substr(date,1,7) m, ROUND(AVG(value),2) a FROM grades WHERE class_id=? AND subject_id=? AND deleted=0 GROUP BY m ORDER BY m", (cid, sel))
    return render_template("teacher/class_stats.html", c=c, subs=subs, sel=sel, per=per, dist=_dist(grades, rules),
                           mean=round(sum(vals) / len(vals), 2) if vals else None,
                           pass_rate=round(100 * sum(1 for v in vals if v >= rules["pass_mark"]) / len(vals)) if vals else None,
                           att=[{"label": r["m"], "value": r["c"]} for r in att], trend=[{"label": r["m"], "value": r["a"]} for r in trend])
