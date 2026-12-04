import json
import secrets
import string
from datetime import timedelta

from flask import Blueprint, render_template, request, redirect, url_for, g, abort

from .db import q, ex, commit
from .security import role_required, audit, hash_pw, revoke_sessions, validate_password
from .grades import school_rules, DEFAULT_RULES
from .notify import notify, parents_of
from .util import today, parse_date, active_year, save_upload

bp = Blueprint("admin", __name__, url_prefix="/admin")
A = role_required("admin")


def _sid():
    return g.user["school_id"]


def temp_password():
    al = string.ascii_letters + string.digits
    while True:
        p = "".join(secrets.choice(al) for _ in range(12))
        if not validate_password(p):
            return p


def _own(table, id_):
    r = q(f"SELECT * FROM {table} WHERE id=? AND school_id=?", (id_, _sid()), one=True)
    if not r:
        abort(404)
    return r


# ---------------------------------------------------------------- users
@bp.route("/users", methods=["GET", "POST"])
@A
def users():
    creds = err = None
    if request.method == "POST":
        act = request.form.get("action")
        if act == "create":
            role = request.form.get("role")
            email = request.form.get("email", "").strip().lower()
            fn, ln = request.form.get("first_name", "").strip(), request.form.get("last_name", "").strip()
            if role not in ("student", "teacher", "parent", "admin") or not (email and fn and ln and "@" in email):
                abort(400)
            if q("SELECT 1 FROM users WHERE lower(email)=?", (email,), one=True):
                err = "email_taken"
            else:
                pw = temp_password()
                uid = ex("INSERT INTO users(school_id,role,email,password_hash,first_name,last_name,lang) VALUES(?,?,?,?,?,?,?)",
                         (_sid(), role, email, hash_pw(pw), fn, ln, request.form.get("lang", "ro") if request.form.get("lang") in ("ro", "hu", "en") else "ro"))
                cid = request.form.get("class_id", type=int)
                if role == "student" and cid:
                    _own("classes", cid)
                    ex("INSERT INTO enrollments(class_id,student_id) VALUES(?,?)", (cid, uid))
                audit("user_create", "user", uid, {"role": role, "email": email})
                commit()
                creds = {"email": email, "password": pw}
        elif act == "toggle":
            u = _own("users", request.form.get("id", type=int))
            if u["id"] == g.user["id"]:
                abort(400)
            ex("UPDATE users SET active=? WHERE id=?", (0 if u["active"] else 1, u["id"]))
            if u["active"]:
                revoke_sessions(u["id"])
            audit("user_deactivate" if u["active"] else "user_activate", "user", u["id"])
            commit()
        elif act == "reset":
            u = _own("users", request.form.get("id", type=int))
            pw = temp_password()
            ex("UPDATE users SET password_hash=?, failed_logins=0, locked_until=NULL WHERE id=?", (hash_pw(pw), u["id"]))
            revoke_sessions(u["id"])
            audit("password_admin_reset", "user", u["id"])
            commit()
            creds = {"email": u["email"], "password": pw}
        elif act == "link":
            p, s = _own("users", request.form.get("parent_id", type=int)), _own("users", request.form.get("student_id", type=int))
            if p["role"] != "parent" or s["role"] != "student":
                abort(400)
            ex("INSERT OR IGNORE INTO parent_links(parent_id,student_id) VALUES(?,?)", (p["id"], s["id"]))
            audit("parent_link", "user", p["id"], {"student_id": s["id"]})
            commit()
        elif act == "unlink":
            p, s = _own("users", request.form.get("parent_id", type=int)), _own("users", request.form.get("student_id", type=int))
            ex("DELETE FROM parent_links WHERE parent_id=? AND student_id=?", (p["id"], s["id"]))
            audit("parent_unlink", "user", p["id"], {"student_id": s["id"]})
            commit()
    role = request.args.get("role", "")
    s = request.args.get("q", "").strip()
    sql, a = """SELECT u.*, (SELECT GROUP_CONCAT(c.name) FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.student_id=u.id) classes,
                (SELECT GROUP_CONCAT(ch.first_name||' '||ch.last_name, ', ') FROM parent_links p JOIN users ch ON ch.id=p.student_id WHERE p.parent_id=u.id) kids
                FROM users u WHERE u.school_id=?""", [_sid()]
    if role in ("student", "teacher", "parent", "admin"):
        sql += " AND u.role=?"
        a.append(role)
    if s:
        sql += " AND (u.first_name||' '||u.last_name LIKE ? OR u.email LIKE ?)"
        a += [f"%{s}%"] * 2
    rows = q(sql + " ORDER BY u.role, u.last_name, u.first_name LIMIT 300", a)
    return render_template("admin/users.html", rows=rows, role=role, s=s, creds=creds, err=err,
                           classes=q("SELECT id,name FROM classes WHERE school_id=? ORDER BY name", (_sid(),)),
                           parents=q("SELECT id,first_name,last_name FROM users WHERE school_id=? AND role='parent' AND active=1 ORDER BY last_name", (_sid(),)),
                           students=q("SELECT id,first_name,last_name FROM users WHERE school_id=? AND role='student' AND active=1 ORDER BY last_name", (_sid(),)))


# ---------------------------------------------------------------- classes / subjects / assignments
@bp.route("/classes", methods=["GET", "POST"])
@A
def classes():
    if request.method == "POST":
        act = request.form.get("action")
        if act == "create":
            yid = request.form.get("year_id", type=int)
            _own("academic_years", yid)
            name = request.form.get("name", "").strip()[:40]
            if not name:
                abort(400)
            ht = request.form.get("homeroom", type=int)
            if ht:
                t = _own("users", ht)
                if t["role"] != "teacher":
                    abort(400)
            cid = ex("INSERT INTO classes(school_id,year_id,name,grade_level,homeroom_teacher_id) VALUES(?,?,?,?,?)",
                     (_sid(), yid, name, request.form.get("grade_level", 0, type=int), ht or None))
            audit("class_create", "class", cid, {"name": name})
        elif act == "enroll":
            c = _own("classes", request.form.get("class_id", type=int))
            s = _own("users", request.form.get("student_id", type=int))
            if s["role"] != "student":
                abort(400)
            # one class per academic year
            if q("""SELECT 1 FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.student_id=? AND c.year_id=?""", (s["id"], c["year_id"]), one=True):
                ex("""DELETE FROM enrollments WHERE student_id=? AND class_id IN (SELECT id FROM classes WHERE year_id=?)""", (s["id"], c["year_id"]))
            ex("INSERT INTO enrollments(class_id,student_id) VALUES(?,?)", (c["id"], s["id"]))
            audit("enroll", "class", c["id"], {"student_id": s["id"]})
        elif act == "unenroll":
            c = _own("classes", request.form.get("class_id", type=int))
            ex("DELETE FROM enrollments WHERE class_id=? AND student_id=?", (c["id"], request.form.get("student_id", type=int)))
            audit("unenroll", "class", c["id"], {"student_id": request.form.get("student_id", type=int)})
        elif act == "assign":
            c = _own("classes", request.form.get("class_id", type=int))
            s = _own("subjects", request.form.get("subject_id", type=int))
            t = _own("users", request.form.get("teacher_id", type=int))
            if t["role"] != "teacher":
                abort(400)
            ex("""INSERT INTO teaching(school_id,class_id,subject_id,teacher_id) VALUES(?,?,?,?)
                  ON CONFLICT(class_id,subject_id) DO UPDATE SET teacher_id=excluded.teacher_id""", (_sid(), c["id"], s["id"], t["id"]))
            audit("teaching_assign", "class", c["id"], {"subject_id": s["id"], "teacher_id": t["id"]})
        elif act == "unassign":
            tid = request.form.get("id", type=int)
            r = _own("teaching", tid)
            ex("DELETE FROM teaching WHERE id=?", (tid,))
            audit("teaching_unassign", "class", r["class_id"], {"subject_id": r["subject_id"]})
        commit()
        return redirect(url_for("admin.classes", open=request.form.get("class_id", type=int)))
    cls = q("""SELECT c.*, y.name year, u.first_name||' '||u.last_name homeroom,
               (SELECT COUNT(*) FROM enrollments WHERE class_id=c.id) n FROM classes c JOIN academic_years y ON y.id=c.year_id
               LEFT JOIN users u ON u.id=c.homeroom_teacher_id WHERE c.school_id=? ORDER BY y.active DESC, c.name""", (_sid(),))
    teach = q("""SELECT t.*, s.name subject, u.first_name||' '||u.last_name teacher FROM teaching t JOIN subjects s ON s.id=t.subject_id
                 JOIN users u ON u.id=t.teacher_id WHERE t.school_id=? ORDER BY s.name""", (_sid(),))
    enr = q("""SELECT e.class_id, u.id, u.first_name, u.last_name FROM enrollments e JOIN users u ON u.id=e.student_id
               JOIN classes c ON c.id=e.class_id WHERE c.school_id=? ORDER BY u.last_name""", (_sid(),))
    return render_template("admin/classes.html", cls=cls, teach=teach, enr=enr, open=request.args.get("open", type=int),
                           years=q("SELECT * FROM academic_years WHERE school_id=? ORDER BY start_date DESC", (_sid(),)),
                           subjects=q("SELECT * FROM subjects WHERE school_id=? ORDER BY name", (_sid(),)),
                           teachers=q("SELECT id,first_name,last_name FROM users WHERE school_id=? AND role='teacher' AND active=1 ORDER BY last_name", (_sid(),)),
                           students=q("SELECT id,first_name,last_name FROM users WHERE school_id=? AND role='student' AND active=1 ORDER BY last_name", (_sid(),)))


@bp.route("/subjects", methods=["GET", "POST"])
@A
def subjects():
    if request.method == "POST":
        act = request.form.get("action")
        if act == "create":
            name = request.form.get("name", "").strip()[:60]
            color = request.form.get("color", "#6b7280")
            if not name or len(color) != 7 or not color.startswith("#"):
                abort(400)
            sid_ = ex("INSERT INTO subjects(school_id,name,color,has_thesis) VALUES(?,?,?,?)", (_sid(), name, color, 1 if request.form.get("has_thesis") else 0))
            audit("subject_create", "subject", sid_, {"name": name})
        elif act == "delete":
            s = _own("subjects", request.form.get("id", type=int))
            if q("SELECT 1 FROM teaching WHERE subject_id=?", (s["id"],), one=True) or q("SELECT 1 FROM grades WHERE subject_id=?", (s["id"],), one=True):
                abort(400)
            ex("DELETE FROM subjects WHERE id=?", (s["id"],))
            audit("subject_delete", "subject", s["id"], {"name": s["name"]})
        commit()
        return redirect(url_for("admin.subjects"))
    return render_template("admin/subjects.html", rows=q("SELECT * FROM subjects WHERE school_id=? ORDER BY name", (_sid(),)))


# ---------------------------------------------------------------- years & calendar
@bp.route("/years", methods=["GET", "POST"])
@A
def years():
    if request.method == "POST":
        act = request.form.get("action")
        if act == "create_year":
            a, b, c = (parse_date(request.form.get(k)) for k in ("start_date", "sem2_start", "end_date"))
            name = request.form.get("name", "").strip()[:40]
            if not (a and b and c and name and a < b < c):
                abort(400)
            ex("INSERT INTO academic_years(school_id,name,start_date,sem2_start,end_date) VALUES(?,?,?,?,?)", (_sid(), name, a.isoformat(), b.isoformat(), c.isoformat()))
            audit("year_create", "year", None, {"name": name})
        elif act == "activate":
            y = _own("academic_years", request.form.get("id", type=int))
            ex("UPDATE academic_years SET active=0 WHERE school_id=?", (_sid(),))
            ex("UPDATE academic_years SET active=1 WHERE id=?", (y["id"],))
            audit("year_activate", "year", y["id"], {"name": y["name"]})
        elif act == "event":
            d = parse_date(request.form.get("date"))
            title = request.form.get("title", "").strip()[:120]
            e = parse_date(request.form.get("end_date"))
            kind = request.form.get("kind", "event")
            if not d or not title or kind not in ("event", "holiday", "exam", "meeting") or (e and e < d):
                abort(400)
            eid = ex("INSERT INTO events(school_id,title,date,end_date,kind) VALUES(?,?,?,?,?)", (_sid(), title, d.isoformat(), e.isoformat() if e else None, kind))
            audit("event_create", "event", eid, {"title": title})
            ids = [r["id"] for r in q("SELECT id FROM users WHERE school_id=? AND active=1", (_sid(),))]
            notify([i for i in ids if i != g.user["id"]], "event", title, d.isoformat(), url_for("core.calendar"), dedupe=f"event:{eid}", school_id=_sid())
        elif act == "event_delete":
            e = _own("events", request.form.get("id", type=int))
            ex("DELETE FROM events WHERE id=?", (e["id"],))
            audit("event_delete", "event", e["id"], {"title": e["title"]})
        commit()
        return redirect(url_for("admin.years"))
    return render_template("admin/years.html", years=q("SELECT * FROM academic_years WHERE school_id=? ORDER BY start_date DESC", (_sid(),)),
                           events=q("SELECT * FROM events WHERE school_id=? ORDER BY date DESC LIMIT 50", (_sid(),)))


# ---------------------------------------------------------------- timetable
@bp.route("/timetable", methods=["GET", "POST"])
@A
def timetable():
    cid = request.values.get("class_id", type=int)
    err = None
    if request.method == "POST":
        act = request.form.get("action")
        if act == "add":
            c = _own("classes", cid)
            subj = request.form.get("subject_id", type=int)
            wd, per = request.form.get("weekday", type=int), request.form.get("period", type=int)
            st, en = request.form.get("start_time", ""), request.form.get("end_time", "")
            t = q("SELECT teacher_id FROM teaching WHERE class_id=? AND subject_id=?", (cid, subj), one=True)
            if not (wd and 1 <= wd <= 7 and per and st and en and st < en):
                abort(400)
            if not t:
                err = "tt_no_teacher"
            elif q("SELECT 1 FROM lessons WHERE class_id=? AND weekday=? AND period=?", (cid, wd, per), one=True):
                err = "tt_slot_taken"
            elif q("SELECT 1 FROM lessons WHERE teacher_id=? AND weekday=? AND start_time<? AND end_time>?", (t["teacher_id"], wd, en, st), one=True):
                err = "tt_teacher_busy"
            else:
                room = request.form.get("room", "").strip()[:20]
                if room and q("SELECT 1 FROM lessons WHERE school_id=? AND room=? AND weekday=? AND start_time<? AND end_time>?", (_sid(), room, wd, en, st), one=True):
                    err = "tt_room_busy"
                else:
                    lid = ex("INSERT INTO lessons(school_id,class_id,subject_id,teacher_id,weekday,period,start_time,end_time,room) VALUES(?,?,?,?,?,?,?,?,?)",
                             (_sid(), cid, subj, t["teacher_id"], wd, per, st, en, room))
                    audit("lesson_create", "lesson", lid, {"class_id": cid, "weekday": wd, "period": per})
                    commit()
                    return redirect(url_for("admin.timetable", class_id=cid))
        elif act == "delete":
            l = _own("lessons", request.form.get("id", type=int))
            ex("DELETE FROM lessons WHERE id=?", (l["id"],))
            audit("lesson_delete", "lesson", l["id"], {"class_id": l["class_id"]})
            commit()
            return redirect(url_for("admin.timetable", class_id=l["class_id"]))
        elif act == "change":
            l = _own("lessons", request.form.get("lesson_id", type=int))
            d = parse_date(request.form.get("date"))
            kind = request.form.get("kind")
            if not d or kind not in ("cancelled", "substitute", "room") or d < today() or d.isoweekday() != l["weekday"]:
                abort(400)
            sub = request.form.get("substitute_teacher_id", type=int) if kind == "substitute" else None
            room = request.form.get("room", "").strip()[:20] if kind == "room" else None
            if kind == "substitute":
                st_ = _own("users", sub)
                if st_["role"] != "teacher" or sub == l["teacher_id"]:
                    abort(400)
            if kind == "room" and not room:
                abort(400)
            note = request.form.get("note", "").strip()[:200]
            ex("""INSERT INTO lesson_changes(school_id,lesson_id,date,kind,substitute_teacher_id,room,note) VALUES(?,?,?,?,?,?,?)
                  ON CONFLICT(lesson_id,date) DO UPDATE SET kind=excluded.kind, substitute_teacher_id=excluded.substitute_teacher_id,
                  room=excluded.room, note=excluded.note""", (_sid(), l["id"], d.isoformat(), kind, sub, room, note))
            audit("lesson_change", "lesson", l["id"], {"date": d.isoformat(), "kind": kind, "substitute": sub, "room": room})
            subj = q("SELECT name FROM subjects WHERE id=?", (l["subject_id"],), one=True)["name"]
            stu = [r["student_id"] for r in q("SELECT student_id FROM enrollments WHERE class_id=?", (l["class_id"],))]
            par = [p["parent_id"] for p in q(f"SELECT parent_id FROM parent_links WHERE student_id IN ({','.join('?' * len(stu)) or 'NULL'})", stu)]
            who = [l["teacher_id"]] + ([sub] if sub else [])
            notify(stu + par + who, "schedule", f"{subj} {d.isoformat()}: {kind}", note, url_for("core.timetable", view="day", date=d.isoformat()),
                   dedupe=f"chg:{l['id']}:{d.isoformat()}:{kind}:{sub}:{room}", school_id=_sid())
            commit()
            return redirect(url_for("admin.timetable", class_id=l["class_id"]))
    classes_ = q("SELECT c.* FROM classes c JOIN academic_years y ON y.id=c.year_id WHERE c.school_id=? ORDER BY y.active DESC, c.name", (_sid(),))
    cid = cid or (classes_[0]["id"] if classes_ else None)
    lessons = changes = []
    subs = []
    if cid:
        _own("classes", cid)
        lessons = q("""SELECT l.*, s.name subject, s.color, u.first_name||' '||u.last_name teacher FROM lessons l JOIN subjects s ON s.id=l.subject_id
                       JOIN users u ON u.id=l.teacher_id WHERE l.class_id=? ORDER BY l.weekday, l.period""", (cid,))
        changes = q("""SELECT ch.*, s.name subject FROM lesson_changes ch JOIN lessons l ON l.id=ch.lesson_id JOIN subjects s ON s.id=l.subject_id
                       WHERE l.class_id=? AND ch.date>=? ORDER BY ch.date""", (cid, today().isoformat()))
        subs = q("SELECT s.* FROM teaching t JOIN subjects s ON s.id=t.subject_id WHERE t.class_id=? ORDER BY s.name", (cid,))
    return render_template("admin/timetable.html", classes=classes_, cid=cid, lessons=lessons, changes=changes, subs=subs, err=err,
                           teachers=q("SELECT id,first_name,last_name FROM users WHERE school_id=? AND role='teacher' AND active=1", (_sid(),)))


# ---------------------------------------------------------------- announcements (redirect to shared page)
@bp.route("/announcements")
@A
def announcements():
    return redirect(url_for("core.announcements"))


# ---------------------------------------------------------------- documents
@bp.route("/documents", methods=["GET", "POST"])
@A
def documents():
    if request.method == "POST":
        title = request.form.get("title", "").strip()[:150]
        aud = request.form.get("audience", "all")
        stu = request.form.get("student_id", type=int)
        if aud not in ("all", "students", "teachers", "parents") or not title:
            abort(400)
        if stu:
            _own("users", stu)
        try:
            fid = save_upload(request.files.get("file"), g.user)
        except ValueError as e:
            abort(400, str(e))
        if not fid:
            abort(400)
        did = ex("INSERT INTO documents(school_id,title,file_id,audience,student_id) VALUES(?,?,?,?,?)", (_sid(), title, fid, aud, stu or None))
        audit("document_create", "document", did, {"title": title, "student_id": stu})
        if stu:
            notify([stu] + parents_of(stu), "announcement", title, "", url_for("student.documents"), dedupe=f"doc:{did}", school_id=_sid())
        commit()
        return redirect(url_for("admin.documents"))
    rows = q("""SELECT d.*, f.name file_name, u.first_name||' '||u.last_name student FROM documents d JOIN files f ON f.id=d.file_id
                LEFT JOIN users u ON u.id=d.student_id WHERE d.school_id=? ORDER BY d.id DESC""", (_sid(),))
    return render_template("admin/documents.html", rows=rows,
                           students=q("SELECT id,first_name,last_name FROM users WHERE school_id=? AND role='student' AND active=1 ORDER BY last_name", (_sid(),)))


# ---------------------------------------------------------------- analytics
@bp.route("/analytics")
@A
def analytics():
    sid = _sid()
    per_class = q("""SELECT c.id, c.name, ROUND(AVG(g.value),2) avg, COUNT(g.id) n,
                     ROUND(100.0*SUM(CASE WHEN g.value>=? THEN 1 ELSE 0 END)/COUNT(g.id),1) pass_rate
                     FROM classes c JOIN grades g ON g.class_id=c.id AND g.deleted=0 AND g.kind!='thesis'
                     WHERE c.school_id=? GROUP BY c.id ORDER BY c.name""", (school_rules(q("SELECT * FROM schools WHERE id=?", (sid,), one=True))["pass_mark"], sid))
    per_subject = q("""SELECT s.name, s.color, ROUND(AVG(g.value),2) avg FROM grades g JOIN subjects s ON s.id=g.subject_id
                       WHERE g.school_id=? AND g.deleted=0 AND g.kind!='thesis' GROUP BY s.id ORDER BY avg DESC""", (sid,))
    dist = q("SELECT value, COUNT(*) c FROM grades WHERE school_id=? AND deleted=0 GROUP BY value ORDER BY value", (sid,))
    att_month = q("""SELECT substr(date,1,7) m, SUM(status='excused') ex_, SUM(status='unexcused') un, SUM(status='late') lt
                     FROM attendance WHERE school_id=? GROUP BY m ORDER BY m""", (sid,))
    att_class = q("""SELECT c.name, COUNT(a.id) total, SUM(a.status='unexcused') un,
                     ROUND(1.0*COUNT(a.id)/NULLIF((SELECT COUNT(*) FROM enrollments WHERE class_id=c.id),0),1) per_student
                     FROM classes c LEFT JOIN attendance a ON a.class_id=c.id WHERE c.school_id=? GROUP BY c.id ORDER BY c.name""", (sid,))
    trend = q("SELECT substr(date,1,7) m, ROUND(AVG(value),2) a FROM grades WHERE school_id=? AND deleted=0 GROUP BY m ORDER BY m", (sid,))
    return render_template("admin/analytics.html", per_class=[dict(r) for r in per_class], per_subject=[dict(r) for r in per_subject],
                           class_bars=[{"label": r["name"], "value": r["avg"]} for r in per_class],
                           subject_bars=[{"label": r["name"], "value": r["avg"], "color": r["color"]} for r in per_subject],
                           dist=[{"label": str(r["value"]), "value": r["c"]} for r in dist],
                           att_month=[{"label": r["m"], "excused": r["ex_"], "unexcused": r["un"], "late": r["lt"]} for r in att_month],
                           att_class=[dict(r) for r in att_class], trend=[{"label": r["m"], "value": r["a"]} for r in trend])


# ---------------------------------------------------------------- audit log
@bp.route("/audit")
@A
def audit_view():
    page = max(request.args.get("page", 1, type=int), 1)
    action = request.args.get("action", "").strip()
    uid = request.args.get("user", type=int)
    sql, a = """SELECT a.*, u.first_name||' '||u.last_name actor FROM audit_log a LEFT JOIN users u ON u.id=a.user_id WHERE a.school_id=?""", [_sid()]
    if action:
        sql += " AND a.action LIKE ?"
        a.append(action + "%")
    if uid:
        sql += " AND a.user_id=?"
        a.append(uid)
    rows = q(sql + " ORDER BY a.id DESC LIMIT 51 OFFSET ?", a + [(page - 1) * 50])
    return render_template("admin/audit.html", rows=rows[:50], more=len(rows) > 50, page=page, action=action, uid=uid,
                           actions=[r["action"] for r in q("SELECT DISTINCT action FROM audit_log WHERE school_id=? ORDER BY action", (_sid(),))])


# ---------------------------------------------------------------- school settings & rules
@bp.route("/school", methods=["GET", "POST"])
@A
def school_settings():
    school = q("SELECT * FROM schools WHERE id=?", (_sid(),), one=True)
    rules = school_rules(school)
    err = None
    if request.method == "POST":
        try:
            new = dict(rules)
            for k in ("scale_min", "scale_max", "pass_mark", "min_grades_for_average", "edit_window_days"):
                new[k] = int(request.form.get(k, rules[k]))
            new["thesis_weight"] = float(request.form.get("thesis_weight", rules["thesis_weight"]))
            for k in ("semester_rounding", "annual_rounding"):
                v = request.form.get(k, rules[k])
                if v not in ("nearest_int", "two_decimals"):
                    raise ValueError
                new[k] = v
            for k in ("teachers_can_delete", "parents_can_message_teachers", "students_can_message_teachers", "students_can_message_students"):
                new[k] = bool(request.form.get(k))
            if not (new["scale_min"] < new["pass_mark"] <= new["scale_max"] and 0 <= new["thesis_weight"] < 1
                    and new["min_grades_for_average"] >= 1 and 0 <= new["edit_window_days"] <= 365):
                raise ValueError
        except (ValueError, TypeError):
            err = "rules_invalid"
        else:
            name = request.form.get("name", "").strip()[:120] or school["name"]
            ex("UPDATE schools SET name=?, city=?, rules=? WHERE id=?", (name, request.form.get("city", "").strip()[:80], json.dumps(new), _sid()))
            audit("school_settings", "school", _sid(), {"before": rules, "after": new})
            commit()
            return redirect(url_for("admin.school_settings", saved=1))
    return render_template("admin/school.html", school=school, rules=rules, err=err, saved=request.args.get("saved"))
