"""Database layer: SQLite (WAL) with strict foreign keys and per-request connections.

Every tenant table carries school_id; all queries in the application filter on it.
"""
import json
import os
import sqlite3
from flask import current_app, g

SCHEMA = """
CREATE TABLE IF NOT EXISTS schools(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, city TEXT DEFAULT '',
  rules TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  role TEXT NOT NULL CHECK(role IN ('student','teacher','parent','admin')),
  email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL, last_name TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'ro',
  theme TEXT NOT NULL DEFAULT 'system', totp_secret TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, failed_logins INTEGER NOT NULL DEFAULT 0, locked_until TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_users_school_role ON users(school_id, role);
CREATE TABLE IF NOT EXISTS sessions(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL, csrf TEXT NOT NULL, user_agent TEXT DEFAULT '', ip TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')), last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL, pending_2fa INTEGER NOT NULL DEFAULT 0, active_child INTEGER);
CREATE TABLE IF NOT EXISTS password_resets(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL, expires_at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS academic_years(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id), name TEXT NOT NULL,
  start_date TEXT NOT NULL, sem2_start TEXT NOT NULL, end_date TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS classes(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  year_id INTEGER NOT NULL REFERENCES academic_years(id), name TEXT NOT NULL, grade_level INTEGER NOT NULL DEFAULT 0,
  homeroom_teacher_id INTEGER REFERENCES users(id));
CREATE TABLE IF NOT EXISTS enrollments(
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(class_id, student_id));
CREATE INDEX IF NOT EXISTS ix_enr_student ON enrollments(student_id);
CREATE TABLE IF NOT EXISTS parent_links(
  parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(parent_id, student_id));
CREATE TABLE IF NOT EXISTS subjects(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id), name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#6b7280', has_thesis INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS teaching(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id), teacher_id INTEGER NOT NULL REFERENCES users(id),
  UNIQUE(class_id, subject_id));
CREATE INDEX IF NOT EXISTS ix_teaching_teacher ON teaching(teacher_id);
CREATE TABLE IF NOT EXISTS lessons(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE, subject_id INTEGER NOT NULL REFERENCES subjects(id),
  teacher_id INTEGER NOT NULL REFERENCES users(id), weekday INTEGER NOT NULL CHECK(weekday BETWEEN 1 AND 7),
  period INTEGER NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, room TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS ix_lessons_class ON lessons(class_id, weekday);
CREATE INDEX IF NOT EXISTS ix_lessons_teacher ON lessons(teacher_id, weekday);
CREATE TABLE IF NOT EXISTS lesson_changes(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE, date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('cancelled','substitute','room')),
  substitute_teacher_id INTEGER REFERENCES users(id), room TEXT, note TEXT DEFAULT '',
  UNIQUE(lesson_id, date));
CREATE TABLE IF NOT EXISTS grades(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  student_id INTEGER NOT NULL REFERENCES users(id), class_id INTEGER NOT NULL REFERENCES classes(id),
  subject_id INTEGER NOT NULL REFERENCES subjects(id), teacher_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('oral','written','test','thesis','homework','project')),
  value INTEGER NOT NULL, weight REAL NOT NULL DEFAULT 1, date TEXT NOT NULL, semester INTEGER NOT NULL,
  comment TEXT DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_grades_student ON grades(student_id, subject_id, semester);
CREATE INDEX IF NOT EXISTS ix_grades_class ON grades(class_id, subject_id);
CREATE TABLE IF NOT EXISTS attendance(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  student_id INTEGER NOT NULL REFERENCES users(id), class_id INTEGER NOT NULL REFERENCES classes(id),
  subject_id INTEGER NOT NULL REFERENCES subjects(id), date TEXT NOT NULL, period INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK(status IN ('unexcused','excused','late')), note TEXT DEFAULT '',
  created_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, date, period));
CREATE INDEX IF NOT EXISTS ix_att_student ON attendance(student_id, date);
CREATE INDEX IF NOT EXISTS ix_att_class ON attendance(class_id, date);
CREATE TABLE IF NOT EXISTS observations(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  student_id INTEGER NOT NULL REFERENCES users(id), teacher_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('positive','negative','neutral')), text TEXT NOT NULL,
  date TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_obs_student ON observations(student_id, date);
CREATE TABLE IF NOT EXISTS exams(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE, subject_id INTEGER NOT NULL REFERENCES subjects(id),
  teacher_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, date TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'test', note TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS ix_exams_class ON exams(class_id, date);
CREATE TABLE IF NOT EXISTS files(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  owner_id INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL, stored_name TEXT NOT NULL,
  size INTEGER NOT NULL, mime TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS homework(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE, subject_id INTEGER NOT NULL REFERENCES subjects(id),
  teacher_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, description TEXT DEFAULT '',
  due_date TEXT NOT NULL, file_id INTEGER REFERENCES files(id), created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_hw_class ON homework(class_id, due_date);
CREATE TABLE IF NOT EXISTS submissions(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  homework_id INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id), text TEXT DEFAULT '', file_id INTEGER REFERENCES files(id),
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')), grade INTEGER, feedback TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','graded','returned')),
  UNIQUE(homework_id, student_id));
CREATE TABLE IF NOT EXISTS materials(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE, subject_id INTEGER NOT NULL REFERENCES subjects(id),
  teacher_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, description TEXT DEFAULT '',
  file_id INTEGER REFERENCES files(id), created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS threads(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id), title TEXT DEFAULT '',
  kind TEXT NOT NULL CHECK(kind IN ('direct','group')), created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS thread_members(
  thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, last_read_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(thread_id, user_id));
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY, thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, file_id INTEGER REFERENCES files(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_msg_thread ON messages(thread_id, id);
CREATE TABLE IF NOT EXISTS announcements(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id),
  author_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, body TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'all' CHECK(audience IN ('all','students','teachers','parents')),
  class_id INTEGER REFERENCES classes(id), important INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id), title TEXT NOT NULL,
  date TEXT NOT NULL, end_date TEXT, kind TEXT NOT NULL DEFAULT 'event');
CREATE TABLE IF NOT EXISTS documents(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id), title TEXT NOT NULL,
  file_id INTEGER NOT NULL REFERENCES files(id), audience TEXT NOT NULL DEFAULT 'all',
  student_id INTEGER REFERENCES users(id), created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS notifications(
  id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT DEFAULT '', link TEXT DEFAULT '',
  dedupe_key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), read_at TEXT,
  UNIQUE(user_id, dedupe_key));
CREATE INDEX IF NOT EXISTS ix_notif_user ON notifications(user_id, read_at, id);
CREATE TABLE IF NOT EXISTS notification_prefs(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL,
  in_app INTEGER NOT NULL DEFAULT 1, email INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id, kind));
CREATE TABLE IF NOT EXISTS email_outbox(
  id INTEGER PRIMARY KEY, school_id INTEGER, to_email TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', error TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at TEXT, dedupe_key TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS audit_log(
  id INTEGER PRIMARY KEY, school_id INTEGER, user_id INTEGER, action TEXT NOT NULL, entity TEXT NOT NULL,
  entity_id INTEGER, detail TEXT NOT NULL DEFAULT '{}', ip TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_audit_school ON audit_log(school_id, id);
"""


def get_db():
    if "db" not in g:
        g.db = connect(current_app.config["DATABASE"])
    return g.db


def connect(path):
    con = sqlite3.connect(path, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=NORMAL")
    con.execute("PRAGMA busy_timeout=10000")
    return con


def close_db(_exc=None):
    con = g.pop("db", None)
    if con is not None:
        con.close()


def init_db(path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    con = connect(path)
    con.executescript(SCHEMA)
    con.commit()
    con.close()


def q(sql, args=(), one=False):
    cur = get_db().execute(sql, args)
    rows = cur.fetchall()
    return (rows[0] if rows else None) if one else rows


def ex(sql, args=()):
    cur = get_db().execute(sql, args)
    return cur.lastrowid


def commit():
    get_db().commit()


def jdump(o):
    return json.dumps(o, ensure_ascii=False, separators=(",", ":"))
