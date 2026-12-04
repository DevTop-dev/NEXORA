import calendar as pycal
import os
from datetime import timedelta

from flask import (Blueprint, render_template, request, redirect, url_for, g, abort, jsonify, send_from_directory,
                   current_app, flash)

from .db import q, ex, commit
from .security import (login_required, role_required, audit, viewed_student_id, children_of, can_view_student)
from .grades import school_rules, overall
from .services import (lessons_for_user, announcements_for, upcoming_exams, homework_for_student, student_grade_data,
                       attendance_summary, allowed_contacts, day_lessons_class)
from .util import today, parse_date, monday, student_class, can_access_file, active_year
from .notify import notify

bp = Blueprint("core", __name__)


@bp.route("/")
def index():
    return redirect(url_for("core.dashboard") if g.user else url_for("auth.login"))


# --------------------------------------------------------------- dashboards
@bp.route("/dashboard")
@login_required
def dashboard():
    u = g.user
    if u["role"] in ("student", "parent"):
        sid = viewed_student_id()
        if not sid:
            return render_template("dashboard_empty.html")
        school = q("SELECT * FROM schools WHERE id=?", (u["school_id"],), one=True)
        rules, rows, subs, ov, cls = student_grade_data(school, sid)
        t0 = today()
        lessons = lessons_for_user(u, sid, t0)
        now_hm = os.environ.get("EREZULTE_NOW") or __import__("datetime").datetime.now().strftime("%H:%M")
        nxt = next((l for l in lessons if not l["cancelled"] and l["end_time"] > now_hm), None)
        if not nxt:  # first lesson of the next school day
            for i in range(1, 8):
                nl = [l for l in lessons_for_user(u, sid, t0 + timedelta(days=i)) if not l["cancelled"]]
                if nl:
                    nxt = dict(nl[0], tomorrow=True)
                    break
        absences = q("""SELECT a.*, s.name subject FROM attendance a JOIN subjects s ON s.id=a.subject_id
                        WHERE a.school_id=? AND a.student_id=? ORDER BY a.date DESC, a.id DESC LIMIT 5""", (u["school_id"], sid))
        exams = upcoming_exams(u["school_id"], cls["id"]) if cls else []
        hw = homework_for_student(u["school_id"], sid, cls["id"], only_pending=True)[:6] if cls else []
        notifs = q("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 5", (u["id"],))
        anns = announcements_for(u, sid, 3)
        perf = [{"label": subs[k]["name"], "value": (v["s2"] or v["s1"] or {}).get("final") if (v["s2"] or v["s1"]) else None,
                  "color": subs[k]["color"]} for k, v in ov.items()]
        trend = _monthly_trend(rows)
        return render_template("dashboards/student.html", sid=sid, rules=rules, rows=rows[:6], lessons=lessons, nxt=nxt,
                               absences=absences, exams=exams, hw=hw, notifs=notifs, anns=anns, perf=perf, trend=trend,
                               avg=overall(ov), att=attendance_summary(u["school_id"], sid), cls=cls, now_hm=now_hm)
    if u["role"] == "teacher":
        t0 = today()
        lessons = lessons_for_user(u, None, t0)
        classes = q("""SELECT c.id, c.name, COUNT(DISTINCT e.student_id) n,
                       GROUP_CONCAT(DISTINCT s.name) subjects
                       FROM teaching t JOIN classes c ON c.id=t.class_id JOIN subjects s ON s.id=t.subject_id
                       LEFT JOIN enrollments e ON e.class_id=c.id
                       WHERE t.teacher_id=? AND t.school_id=? GROUP BY c.id ORDER BY c.name""", (u["id"], u["school_id"]))
        to_review = q("""SELECT COUNT(*) c FROM submissions s JOIN homework h ON h.id=s.homework_id
                         WHERE h.teacher_id=? AND s.status='submitted'""", (u["id"],), one=True)["c"]
        exams = q("""SELECT e.*, s.name subject, c.name class_name FROM exams e JOIN subjects s ON s.id=e.subject_id
                     JOIN classes c ON c.id=e.class_id WHERE e.teacher_id=? AND e.date>=? ORDER BY e.date LIMIT 5""",
                  (u["id"], today().isoformat()))
        recent = q("""SELECT g.*, s.name subject, st.first_name||' '||st.last_name student FROM grades g
                      JOIN subjects s ON s.id=g.subject_id JOIN users st ON st.id=g.student_id
                      WHERE g.teacher_id=? AND g.deleted=0 ORDER BY g.id DESC LIMIT 6""", (u["id"],))
        at_risk = q("""SELECT st.id, st.first_name||' '||st.last_name name, c.name class_name, s.name subject, ROUND(AVG(g.value),2) avg
                       FROM grades g JOIN users st ON st.id=g.student_id JOIN classes c ON c.id=g.class_id
                       JOIN subjects s ON s.id=g.subject_id
                       WHERE g.teacher_id=? AND g.deleted=0 AND g.kind!='thesis'
                       GROUP BY g.student_id, g.subject_id HAVING AVG(g.value) < 5.5 ORDER BY avg LIMIT 6""", (u["id"],))
        return render_template("dashboards/teacher.html", lessons=lessons, classes=classes, to_review=to_review, exams=exams,
                               recent=recent, at_risk=at_risk, anns=announcements_for(u, None, 3),
                               notifs=q("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 5", (u["id"],)))
    # admin
    sid = u["school_id"]
    c = lambda sql, *a: q(sql, (sid,) + a, one=True)["c"]
    stats = {"students": c("SELECT COUNT(*) c FROM users WHERE school_id=? AND role='student' AND active=1"),
             "teachers": c("SELECT COUNT(*) c FROM users WHERE school_id=? AND role='teacher' AND active=1"),
             "parents": c("SELECT COUNT(*) c FROM users WHERE school_id=? AND role='parent' AND active=1"),
             "classes": c("SELECT COUNT(*) c FROM classes c JOIN academic_years y ON y.id=c.year_id AND y.active=1 WHERE c.school_id=?"),
             "absences_week": c("SELECT COUNT(*) c FROM attendance WHERE school_id=? AND date>=?", (today() - timedelta(days=7)).isoformat()),
             "grades_week": c("SELECT COUNT(*) c FROM grades WHERE school_id=? AND deleted=0 AND date>=?", (today() - timedelta(days=7)).isoformat())}
    audit_rows = q("""SELECT a.*, u.first_name||' '||u.last_name actor FROM audit_log a LEFT JOIN users u ON u.id=a.user_id
                      WHERE a.school_id=? ORDER BY a.id DESC LIMIT 8""", (sid,))
    per_class = q("""SELECT c.name, ROUND(AVG(g.value),2) avg FROM grades g JOIN classes c ON c.id=g.class_id
                     WHERE g.school_id=? AND g.deleted=0 GROUP BY c.id ORDER BY c.name""", (sid,))
    return render_template("dashboards/admin.html", stats=stats, audit_rows=audit_rows, per_class=[dict(r) for r in per_class], per_class_data=[{"label": r["name"], "value": r["avg"]} for r in per_class],
                           year=active_year(sid), anns=announcements_for(u, None, 3))


def _monthly_trend(rows):
    by = {}
    for r in rows:
        by.setdefault(r["date"][:7], []).append(r["value"])
    return [{"label": k, "value": round(sum(v) / len(v), 2)} for k, v in sorted(by.items())][-8:]


@bp.route("/child/<int:cid>", methods=["POST"])
@role_required("parent")
def switch_child(cid):
    if cid not in [c["id"] for c in children_of(g.user["id"])]:
        abort(403)
    ex("UPDATE sessions SET active_child=? WHERE id=?", (cid, g.sess["id"]))
    commit()
    nxt = request.form.get("next", "")
    return redirect(nxt if nxt.startswith("/") and not nxt.startswith("//") else url_for("core.dashboard"))


# --------------------------------------------------------------- notifications
@bp.route("/notifications")
@login_required
def notifications():
    kind = request.args.get("kind")
    sql, a = "SELECT * FROM notifications WHERE user_id=?", [g.user["id"]]
    if kind:
        sql += " AND kind=?"
        a.append(kind)
    rows = q(sql + " ORDER BY id DESC LIMIT 100", a)
    return render_template("notifications.html", rows=rows, kind=kind)


@bp.route("/notifications/read", methods=["POST"])
@login_required
def notifications_read():
    nid = request.form.get("id", type=int)
    if nid:
        ex("UPDATE notifications SET read_at=datetime('now') WHERE id=? AND user_id=? AND read_at IS NULL", (nid, g.user["id"]))
    else:
        ex("UPDATE notifications SET read_at=datetime('now') WHERE user_id=? AND read_at IS NULL", (g.user["id"],))
    commit()
    if request.headers.get("X-Requested-With") == "fetch":
        return jsonify(ok=True)
    link = request.form.get("go")
    return redirect(link if link and link.startswith("/") and not link.startswith("//") else url_for("core.notifications"))


@bp.route("/api/notifications/poll")
@login_required
def notifications_poll():
    after = request.args.get("after", 0, type=int)
    rows = q("""SELECT id,kind,title,body,link FROM notifications WHERE user_id=? AND id>? AND read_at IS NULL
                ORDER BY id LIMIT 10""", (g.user["id"], after))
    cnt = q("SELECT COUNT(*) c, COALESCE(MAX(id),0) m FROM notifications WHERE user_id=? AND read_at IS NULL", (g.user["id"],), one=True)
    mx = q("SELECT COALESCE(MAX(id),0) m FROM notifications WHERE user_id=?", (g.user["id"],), one=True)["m"]
    return jsonify(unread=cnt["c"], max_id=mx, items=[dict(r) for r in rows])


# --------------------------------------------------------------- timetable
@bp.route("/timetable")
@login_required
def timetable():
    u = g.user
    if u["role"] == "admin":
        return redirect(url_for("admin.timetable"))
    sid = viewed_student_id()
    view = request.args.get("view", "week")
    d = parse_date(request.args.get("date"), today())
    if view == "month":
        first = d.replace(day=1)
        weeks = pycal.Calendar(0).monthdatescalendar(d.year, d.month)
        days = {}
        cls = student_class(sid, u["school_id"]) if sid else None
        lo, hi = weeks[0][0].isoformat(), weeks[-1][-1].isoformat()
        ex_rows = []
        if cls:
            ex_rows = q("""SELECT e.date, e.title, s.name subject, s.color FROM exams e JOIN subjects s ON s.id=e.subject_id
                           WHERE e.class_id=? AND e.date BETWEEN ? AND ?""", (cls["id"], lo, hi))
        elif u["role"] == "teacher":
            ex_rows = q("""SELECT e.date, e.title, s.name subject, s.color FROM exams e JOIN subjects s ON s.id=e.subject_id
                           WHERE e.teacher_id=? AND e.date BETWEEN ? AND ?""", (u["id"], lo, hi))
        for r in ex_rows:
            days.setdefault(r["date"], []).append(dict(r, kind="exam"))
        for r in q("SELECT date,title FROM events WHERE school_id=? AND date BETWEEN ? AND ?", (u["school_id"], lo, hi)):
            days.setdefault(r["date"], []).append(dict(r, kind="event", color="#6b7280"))
        for w in weeks:
            for day in w:
                if day.weekday() < 5 and day.month == d.month:
                    ls = lessons_for_user(u, sid, day)
                    n_ch = sum(1 for l in ls if l["change_kind"])
                    if n_ch:
                        days.setdefault(day.isoformat(), []).append({"kind": "change", "title": str(n_ch), "color": "#f59e0b"})
        prev = (first - timedelta(days=1)).replace(day=1)
        nxt = (first + timedelta(days=32)).replace(day=1)
        return render_template("timetable.html", view="month", d=d, weeks=weeks, days=days, prev=prev, nxt=nxt)
    if view == "day":
        ls = lessons_for_user(u, sid, d)
        return render_template("timetable.html", view="day", d=d, lessons=ls, prev=d - timedelta(days=1), nxt=d + timedelta(days=1))
    mon = monday(d)
    week = {}
    periods = {}
    for i in range(5):
        day = mon + timedelta(days=i)
        ls = lessons_for_user(u, sid, day)
        week[day] = ls
        for l in ls:
            periods[l["period"]] = (l["start_time"], l["end_time"])
    return render_template("timetable.html", view="week", d=d, mon=mon, week=week, periods=sorted(periods.items()),
                           prev=mon - timedelta(days=7), nxt=mon + timedelta(days=7))


# --------------------------------------------------------------- calendar & announcements
@bp.route("/calendar")
@login_required
def calendar():
    d = parse_date(request.args.get("date"), today()).replace(day=1)
    weeks = pycal.Calendar(0).monthdatescalendar(d.year, d.month)
    lo, hi = weeks[0][0].isoformat(), weeks[-1][-1].isoformat()
    u = g.user
    days = {}
    for r in q("SELECT * FROM events WHERE school_id=? AND date<=? AND COALESCE(end_date,date)>=?", (u["school_id"], hi, lo)):
        s = parse_date(r["date"])
        e = parse_date(r["end_date"] or r["date"])
        cur = s
        while cur <= e:
            days.setdefault(cur.isoformat(), []).append({"title": r["title"], "kind": r["kind"]})
            cur += timedelta(days=1)
    sid = viewed_student_id()
    cls = student_class(sid, u["school_id"]) if sid else None
    if cls:
        rows = q("SELECT e.date,e.title,s.name subject FROM exams e JOIN subjects s ON s.id=e.subject_id WHERE e.class_id=? AND e.date BETWEEN ? AND ?",
                 (cls["id"], lo, hi))
    elif u["role"] == "teacher":
        rows = q("SELECT e.date,e.title,s.name subject FROM exams e JOIN subjects s ON s.id=e.subject_id WHERE e.teacher_id=? AND e.date BETWEEN ? AND ?",
                 (u["id"], lo, hi))
    else:
        rows = []
    for r in rows:
        days.setdefault(r["date"], []).append({"title": f"{r['subject']}: {r['title']}", "kind": "exam"})
    upcoming = q("SELECT * FROM events WHERE school_id=? AND COALESCE(end_date,date)>=? ORDER BY date LIMIT 10", (u["school_id"], today().isoformat()))
    return render_template("calendar.html", d=d, weeks=weeks, days=days, upcoming=upcoming,
                           prev=(d - timedelta(days=1)).replace(day=1), nxt=(d + timedelta(days=32)).replace(day=1))


@bp.route("/announcements", methods=["GET", "POST"])
@login_required
def announcements():
    u = g.user
    if request.method == "POST":
        if u["role"] not in ("teacher", "admin"):
            abort(403)
        title, body = request.form.get("title", "").strip(), request.form.get("body", "").strip()
        cid = request.form.get("class_id", type=int)
        aud = request.form.get("audience", "all")
        if u["role"] == "teacher":  # teachers can only address classes they teach
            if not cid or not q("SELECT 1 FROM teaching WHERE teacher_id=? AND class_id=? AND school_id=?", (u["id"], cid, u["school_id"]), one=True):
                abort(403)
            aud = "all"
        elif cid and not q("SELECT 1 FROM classes WHERE id=? AND school_id=?", (cid, u["school_id"]), one=True):
            abort(404)
        if aud not in ("all", "students", "teachers", "parents"):
            abort(400)
        if not title or not body:
            abort(400)
        aid = ex("INSERT INTO announcements(school_id,author_id,title,body,audience,class_id,important) VALUES(?,?,?,?,?,?,?)",
                 (u["school_id"], u["id"], title[:200], body[:5000], aud, cid, 1 if request.form.get("important") else 0))
        audit("announcement_create", "announcement", aid, {"title": title, "class_id": cid, "audience": aud})
        _announce_notify(u, aid, title, aud, cid)
        commit()
        return redirect(url_for("core.announcements"))
    my_classes = []
    if u["role"] == "teacher":
        my_classes = q("SELECT DISTINCT c.id,c.name FROM teaching t JOIN classes c ON c.id=t.class_id WHERE t.teacher_id=?", (u["id"],))
    elif u["role"] == "admin":
        my_classes = q("SELECT id,name FROM classes WHERE school_id=? ORDER BY name", (u["school_id"],))
    return render_template("announcements.html", rows=announcements_for(u, None, 50), my_classes=my_classes)


def _announce_notify(u, aid, title, aud, cid):
    sid = u["school_id"]
    if cid:
        ids = [r["student_id"] for r in q("SELECT student_id FROM enrollments WHERE class_id=?", (cid,))]
        ids += [r["parent_id"] for r in q("SELECT parent_id FROM parent_links WHERE student_id IN (SELECT student_id FROM enrollments WHERE class_id=?)", (cid,))]
    else:
        roles = {"all": ("student", "teacher", "parent", "admin"), "students": ("student",), "teachers": ("teacher",), "parents": ("parent",)}[aud]
        ids = [r["id"] for r in q(f"SELECT id FROM users WHERE school_id=? AND active=1 AND role IN ({','.join('?' * len(roles))})", (sid,) + roles)]
    notify([i for i in ids if i != u["id"]], "announcement", title, "", url_for("core.announcements"), dedupe=f"ann:{aid}", school_id=sid)


# --------------------------------------------------------------- messaging
def _thread_for(user, tid):
    return q("""SELECT t.* FROM threads t JOIN thread_members m ON m.thread_id=t.id
                WHERE t.id=? AND m.user_id=? AND t.school_id=?""", (tid, user["id"], user["school_id"]), one=True)


@bp.route("/messages")
@login_required
def messages():
    u = g.user
    s = request.args.get("q", "").strip()
    args = [u["id"], u["id"], u["id"]]
    where = ""
    if s:
        like = f"%{s}%"
        where = """AND (t.title LIKE ? OR t.id IN (SELECT thread_id FROM messages WHERE body LIKE ?)
                   OR t.id IN (SELECT tm.thread_id FROM thread_members tm JOIN users x ON x.id=tm.user_id
                               WHERE x.first_name||' '||x.last_name LIKE ?))"""
        args += [like, like, like]
    rows = q(f"""SELECT t.*, (SELECT body FROM messages WHERE thread_id=t.id ORDER BY id DESC LIMIT 1) last_body,
                 (SELECT COUNT(*) FROM messages WHERE thread_id=t.id AND id>m.last_read_id AND sender_id!=?) unread,
                 (SELECT GROUP_CONCAT(x.first_name||' '||x.last_name, ', ') FROM thread_members tm JOIN users x ON x.id=tm.user_id
                  WHERE tm.thread_id=t.id AND tm.user_id!=?) others
                 FROM threads t JOIN thread_members m ON m.thread_id=t.id AND m.user_id=?
                 WHERE t.school_id={int(u['school_id'])} {where} ORDER BY t.updated_at DESC LIMIT 100""", args)
    return render_template("messages/list.html", rows=rows, s=s)


@bp.route("/messages/new", methods=["GET", "POST"])
@login_required
def message_new():
    u = g.user
    rules = school_rules(q("SELECT * FROM schools WHERE id=?", (u["school_id"],), one=True))
    contacts = allowed_contacts(u, rules)
    ok = {c["id"] for c in contacts}
    if request.method == "POST":
        rec = [int(x) for x in request.form.getlist("to") if x.isdigit()]
        body = request.form.get("body", "").strip()
        if not rec or not body or not set(rec) <= ok:
            abort(403 if rec and not set(rec) <= ok else 400)
        group = len(rec) > 1
        if group and u["role"] not in ("teacher", "admin"):
            abort(403)
        if _rate_limited(u["id"]):
            abort(400)
        if not group:  # reuse an existing direct thread
            ex_t = q("""SELECT t.id FROM threads t WHERE t.kind='direct' AND t.school_id=? AND
                        EXISTS(SELECT 1 FROM thread_members WHERE thread_id=t.id AND user_id=?) AND
                        EXISTS(SELECT 1 FROM thread_members WHERE thread_id=t.id AND user_id=?)""", (u["school_id"], u["id"], rec[0]), one=True)
            if ex_t:
                return _post_message(u, ex_t["id"], body, redirect_to=True)
        tid = ex("INSERT INTO threads(school_id,title,kind,created_by) VALUES(?,?,?,?)",
                 (u["school_id"], request.form.get("title", "").strip()[:120] if group else "", "group" if group else "direct", u["id"]))
        for uid in set(rec + [u["id"]]):
            ex("INSERT INTO thread_members(thread_id,user_id) VALUES(?,?)", (tid, uid))
        audit("thread_create", "thread", tid, {"members": sorted(set(rec + [u["id"]]))})
        return _post_message(u, tid, body, redirect_to=True)
    return render_template("messages/new.html", contacts=contacts, pre=request.args.get("to", type=int))


def _rate_limited(uid):
    return q("SELECT COUNT(*) c FROM messages WHERE sender_id=? AND created_at>datetime('now','-1 minute')", (uid,), one=True)["c"] >= 20


def _post_message(u, tid, body, redirect_to=False, file_id=None):
    mid = ex("INSERT INTO messages(thread_id,sender_id,body,file_id) VALUES(?,?,?,?)", (tid, u["id"], body[:4000], file_id))
    ex("UPDATE threads SET updated_at=datetime('now') WHERE id=?", (tid,))
    ex("UPDATE thread_members SET last_read_id=? WHERE thread_id=? AND user_id=?", (mid, tid, u["id"]))
    others = [r["user_id"] for r in q("SELECT user_id FROM thread_members WHERE thread_id=? AND user_id!=?", (tid, u["id"]))]
    notify(others, "message", f"{u['first_name']} {u['last_name']}", body[:140], url_for("core.thread", tid=tid),
           dedupe=f"msg:{mid}", school_id=u["school_id"])
    commit()
    return redirect(url_for("core.thread", tid=tid)) if redirect_to else mid


@bp.route("/messages/<int:tid>", methods=["GET", "POST"])
@login_required
def thread(tid):
    u = g.user
    t = _thread_for(u, tid)
    if not t:
        abort(404)
    if request.method == "POST":
        body = request.form.get("body", "").strip()
        fid = None
        try:
            from .util import save_upload
            fid = save_upload(request.files.get("file"), u)
        except ValueError as e:
            abort(400, str(e))
        if not body and not fid:
            abort(400)
        if _rate_limited(u["id"]):
            abort(400)
        _post_message(u, tid, body or "📎", file_id=fid)
        return redirect(url_for("core.thread", tid=tid))
    msgs = q("""SELECT m.*, x.first_name||' '||x.last_name sender, f.name file_name FROM messages m JOIN users x ON x.id=m.sender_id
                LEFT JOIN files f ON f.id=m.file_id WHERE m.thread_id=? ORDER BY m.id""", (tid,))
    members = q("""SELECT x.id, x.first_name||' '||x.last_name name, tm.last_read_id FROM thread_members tm JOIN users x ON x.id=tm.user_id
                   WHERE tm.thread_id=?""", (tid,))
    last = msgs[-1]["id"] if msgs else 0
    ex("UPDATE thread_members SET last_read_id=? WHERE thread_id=? AND user_id=?", (last, tid, u["id"]))
    commit()
    return render_template("messages/thread.html", th=t, msgs=msgs, members=members)


# --------------------------------------------------------------- files
@bp.route("/files/<int:fid>")
@login_required
def download(fid):
    f = q("SELECT * FROM files WHERE id=?", (fid,), one=True)
    if not can_access_file(g.user, f):
        abort(404)  # do not reveal existence
    folder = os.path.join(current_app.config["UPLOAD_DIR"], str(f["school_id"]))
    resp = send_from_directory(folder, f["stored_name"], as_attachment=True, download_name=f["name"])
    resp.headers["Cache-Control"] = "private, no-store"
    return resp
