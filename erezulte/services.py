"""Shared read-side queries used by several role views. Every query is school-scoped."""
from datetime import timedelta

from .db import q
from .grades import school_rules, student_overview, overall
from .security import children_of
from .util import student_class, today, parse_date


def _lesson_rows(school_id, where, args, day):
    iso = day.isoformat()
    rows = q(f"""SELECT l.*, s.name subject, s.color, c.name class_name,
                        t.first_name||' '||t.last_name teacher,
                        ch.kind change_kind, ch.room change_room, ch.note change_note, ch.substitute_teacher_id,
                        st.first_name||' '||st.last_name sub_teacher
                 FROM lessons l JOIN subjects s ON s.id=l.subject_id JOIN classes c ON c.id=l.class_id
                 JOIN users t ON t.id=l.teacher_id
                 LEFT JOIN lesson_changes ch ON ch.lesson_id=l.id AND ch.date=?
                 LEFT JOIN users st ON st.id=ch.substitute_teacher_id
                 WHERE l.school_id=? AND l.weekday=? AND ({where}) ORDER BY l.period""",
             [iso, school_id, day.isoweekday()] + list(args))
    out = []
    for r in rows:
        d = dict(r)
        d["date"] = iso
        d["cancelled"] = r["change_kind"] == "cancelled"
        d["room_now"] = r["change_room"] if r["change_kind"] == "room" and r["change_room"] else r["room"]
        d["teacher_now"] = r["sub_teacher"] if r["change_kind"] == "substitute" and r["sub_teacher"] else r["teacher"]
        d["substituted"] = r["change_kind"] == "substitute"
        out.append(d)
    return out


def day_lessons_class(school_id, class_id, day):
    return _lesson_rows(school_id, "l.class_id=?", [class_id], day)


def day_lessons_teacher(school_id, teacher_id, day):
    # own lessons that are not handed to a substitute + lessons where I substitute
    rows = _lesson_rows(school_id, "l.teacher_id=? OR l.id IN (SELECT lesson_id FROM lesson_changes WHERE substitute_teacher_id=? AND date=?)",
                        [teacher_id, teacher_id, day.isoformat()], day)
    return [r for r in rows if (r["teacher_id"] == teacher_id and not r["substituted"]) or r["substitute_teacher_id"] == teacher_id or r["cancelled"] and r["teacher_id"] == teacher_id]


def lessons_for_user(user, student_id, day):
    if user["role"] == "teacher":
        return day_lessons_teacher(user["school_id"], user["id"], day)
    if student_id:
        c = student_class(student_id, user["school_id"])
        return day_lessons_class(user["school_id"], c["id"], day) if c else []
    return []


def announcements_for(user, student_id=None, limit=20):
    role = user["role"]
    if role == "admin":
        return q("""SELECT a.*, u.first_name||' '||u.last_name author, c.name class_name FROM announcements a
                    JOIN users u ON u.id=a.author_id LEFT JOIN classes c ON c.id=a.class_id
                    WHERE a.school_id=? ORDER BY a.id DESC LIMIT ?""", (user["school_id"], limit))
    if role == "teacher":
        cls = [r["class_id"] for r in q("SELECT DISTINCT class_id FROM teaching WHERE teacher_id=?", (user["id"],))]
    elif role == "student":
        cls = [r["class_id"] for r in q("SELECT class_id FROM enrollments WHERE student_id=?", (user["id"],))]
    else:
        ids = [c["id"] for c in children_of(user["id"])]
        cls = [r["class_id"] for r in q(f"SELECT class_id FROM enrollments WHERE student_id IN ({','.join('?' * len(ids)) or 'NULL'})", ids)]
    ph = ",".join("?" * len(cls)) or "NULL"
    return q(f"""SELECT a.*, u.first_name||' '||u.last_name author, c.name class_name FROM announcements a
                 JOIN users u ON u.id=a.author_id LEFT JOIN classes c ON c.id=a.class_id
                 WHERE a.school_id=? AND a.audience IN ('all',?) AND (a.class_id IS NULL OR a.class_id IN ({ph}))
                 ORDER BY a.id DESC LIMIT ?""", [user["school_id"], role + "s"] + cls + [limit])


def upcoming_exams(school_id, class_id, days=30, limit=10):
    t0 = today()
    return q("""SELECT e.*, s.name subject, s.color FROM exams e JOIN subjects s ON s.id=e.subject_id
                WHERE e.school_id=? AND e.class_id=? AND e.date BETWEEN ? AND ? ORDER BY e.date LIMIT ?""",
             (school_id, class_id, t0.isoformat(), (t0 + timedelta(days=days)).isoformat(), limit))


def homework_for_student(school_id, student_id, class_id, only_pending=False, limit=100):
    rows = q("""SELECT h.*, s.name subject, s.color, u.first_name||' '||u.last_name teacher,
                       sb.id sub_id, sb.status sub_status, sb.grade sub_grade, sb.feedback, sb.submitted_at
                FROM homework h JOIN subjects s ON s.id=h.subject_id JOIN users u ON u.id=h.teacher_id
                LEFT JOIN submissions sb ON sb.homework_id=h.id AND sb.student_id=?
                WHERE h.school_id=? AND h.class_id=? ORDER BY h.due_date DESC LIMIT ?""", (student_id, school_id, class_id, limit))
    t0 = today().isoformat()
    out = []
    for r in rows:
        d = dict(r)
        d["state"] = ("graded" if r["sub_status"] == "graded" else "submitted" if r["sub_id"] else
                      "overdue" if r["due_date"] < t0 else "pending")
        if only_pending and d["state"] not in ("pending", "overdue"):
            continue
        out.append(d)
    return out


def student_grade_data(school, student_id):
    rules = school_rules(school)
    rows = q("""SELECT g.*, s.name subject, s.color FROM grades g JOIN subjects s ON s.id=g.subject_id
                WHERE g.school_id=? AND g.student_id=? AND g.deleted=0 ORDER BY g.date DESC, g.id DESC""", (school["id"], student_id))
    cls = student_class(student_id, school["id"])
    subs = {}
    if cls:
        for r in q("""SELECT s.* FROM teaching t JOIN subjects s ON s.id=t.subject_id WHERE t.class_id=? ORDER BY s.name""", (cls["id"],)):
            subs[r["id"]] = r
    ov = student_overview(rows, subs, rules)
    return rules, rows, subs, ov, cls


def attendance_summary(school_id, student_id):
    rows = q("SELECT status, COUNT(*) c FROM attendance WHERE school_id=? AND student_id=? GROUP BY status", (school_id, student_id))
    d = {"unexcused": 0, "excused": 0, "late": 0}
    for r in rows:
        d[r["status"]] = r["c"]
    d["total"] = d["unexcused"] + d["excused"]
    return d


def allowed_contacts(user, rules):
    """Messaging policy for a school with minors. Returns list of user rows the user may start a conversation with."""
    sid, role, uid = user["school_id"], user["role"], user["id"]
    cols = "u.id,u.first_name,u.last_name,u.role"
    if role == "admin":
        return q(f"SELECT {cols} FROM users u WHERE u.school_id=? AND u.active=1 AND u.id!=? ORDER BY u.role,u.first_name", (sid, uid))
    if role == "teacher":
        return q(f"""SELECT DISTINCT {cols} FROM users u WHERE u.school_id=? AND u.active=1 AND u.id!=? AND (
                    u.role IN ('teacher','admin')
                    OR (u.role='student' AND u.id IN (SELECT e.student_id FROM enrollments e WHERE e.class_id IN
                         (SELECT class_id FROM teaching WHERE teacher_id=? UNION SELECT id FROM classes WHERE homeroom_teacher_id=?)))
                    OR (u.role='parent' AND u.id IN (SELECT p.parent_id FROM parent_links p JOIN enrollments e ON e.student_id=p.student_id
                         WHERE e.class_id IN (SELECT class_id FROM teaching WHERE teacher_id=? UNION SELECT id FROM classes WHERE homeroom_teacher_id=?))))
                    ORDER BY u.role,u.first_name""", (sid, uid, uid, uid, uid, uid))
    if role in ("student", "parent"):
        if role == "student":
            allow = rules["students_can_message_teachers"]
            sids = [uid]
        else:
            allow = rules["parents_can_message_teachers"]
            sids = [c["id"] for c in children_of(uid)]
        ph = ",".join("?" * len(sids)) or "NULL"
        cls = [r["class_id"] for r in q(f"SELECT class_id FROM enrollments WHERE student_id IN ({ph})", sids)]
        cph = ",".join("?" * len(cls)) or "NULL"
        out = list(q(f"""SELECT DISTINCT {cols} FROM users u WHERE u.school_id=? AND u.active=1 AND (
                         u.role='admin' OR (u.role='teacher' AND u.id IN
                           (SELECT teacher_id FROM teaching WHERE class_id IN ({cph}) UNION SELECT homeroom_teacher_id FROM classes WHERE id IN ({cph}))))
                         ORDER BY u.role,u.first_name""", [sid] + cls + cls)) if cls else []
        out = [u for u in out if u["role"] == "admin" or allow]
        if role == "student" and rules["students_can_message_students"] and cls:
            out += list(q(f"""SELECT DISTINCT {cols} FROM users u WHERE u.school_id=? AND u.active=1 AND u.role='student' AND u.id!=?
                              AND u.id IN (SELECT student_id FROM enrollments WHERE class_id IN ({cph}))""", [sid, uid] + cls))
        return out
    return []
