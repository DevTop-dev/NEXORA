import os
import re
import sys
import tempfile

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ["EREZULTE_TODAY"] = "2026-12-04"
os.environ["EREZULTE_HASH_METHOD"] = "pbkdf2:sha256:1000"

from erezulte.app import create_app
from erezulte import db as dbm
from erezulte.seed import make_school, make_user, make_year

PW = "Test-Parola-2026"


class World:
    pass


@pytest.fixture()
def app(tmp_path):
    os.environ["EREZULTE_INSTANCE"] = str(tmp_path)
    a = create_app({"TESTING": True})
    con = dbm.connect(a.config["DATABASE"])
    w = World()
    # ---- school A
    w.A = make_school(con, "School A", "a")
    y = make_year(con, w.A)
    ids = {}
    for key, role, first in [("adminA", "admin", "Ada"), ("t1", "teacher", "Tom"), ("t2", "teacher", "Tia"), ("t3", "teacher", "Tex"),
                             ("s1", "student", "Sam"), ("s2", "student", "Sue"), ("s3", "student", "Stu"),
                             ("p1", "parent", "Pam"), ("p3", "parent", "Pat")]:
        ids[key] = make_user(con, w.A, role, f"{key}@a.test", first, key.upper(), password=PW, demo=0)
    mathid = con.execute("INSERT INTO subjects(school_id,name,color,has_thesis) VALUES(?,?,?,1)", (w.A, "Math", "#6366f1")).lastrowid
    roid = con.execute("INSERT INTO subjects(school_id,name,color) VALUES(?,?,?)", (w.A, "Romanian", "#ef4444")).lastrowid
    c9a = con.execute("INSERT INTO classes(school_id,year_id,name,grade_level,homeroom_teacher_id) VALUES(?,?,?,?,?)", (w.A, y, "9A", 9, ids["t2"])).lastrowid
    c9b = con.execute("INSERT INTO classes(school_id,year_id,name,grade_level,homeroom_teacher_id) VALUES(?,?,?,?,?)", (w.A, y, "9B", 9, ids["t3"])).lastrowid
    for cl, sub, te in [(c9a, mathid, ids["t1"]), (c9a, roid, ids["t2"]), (c9b, mathid, ids["t3"]), (c9b, roid, ids["t3"])]:
        con.execute("INSERT INTO teaching(school_id,class_id,subject_id,teacher_id) VALUES(?,?,?,?)", (w.A, cl, sub, te))
    for cl, st in [(c9a, ids["s1"]), (c9a, ids["s2"]), (c9b, ids["s3"])]:
        con.execute("INSERT INTO enrollments(class_id,student_id) VALUES(?,?)", (cl, st))
    con.execute("INSERT INTO parent_links(parent_id,student_id) VALUES(?,?)", (ids["p1"], ids["s1"]))
    con.execute("INSERT INTO parent_links(parent_id,student_id) VALUES(?,?)", (ids["p3"], ids["s3"]))
    # lessons for 9A: Math Monday p1 (t1), Romanian Monday p2 (t2)
    for sub, te, per, st, en in [(mathid, ids["t1"], 1, "08:00", "08:50"), (roid, ids["t2"], 2, "09:00", "09:50")]:
        con.execute("INSERT INTO lessons(school_id,class_id,subject_id,teacher_id,weekday,period,start_time,end_time,room) VALUES(?,?,?,?,1,?,?,?,?)",
                    (w.A, c9a, sub, te, per, st, en, "101"))
    # ---- school B
    w.B = make_school(con, "School B", "b")
    yb = make_year(con, w.B)
    ids["adminB"] = make_user(con, w.B, "admin", "adminB@b.test", "Bea", "ADMINB", password=PW, demo=0)
    ids["tB"] = make_user(con, w.B, "teacher", "tB@b.test", "Bob", "TB", password=PW, demo=0)
    ids["sB"] = make_user(con, w.B, "student", "sB@b.test", "Bill", "SB", password=PW, demo=0)
    subB = con.execute("INSERT INTO subjects(school_id,name) VALUES(?,?)", (w.B, "Math")).lastrowid
    cB = con.execute("INSERT INTO classes(school_id,year_id,name,homeroom_teacher_id) VALUES(?,?,?,?)", (w.B, yb, "9A", ids["tB"])).lastrowid
    con.execute("INSERT INTO teaching(school_id,class_id,subject_id,teacher_id) VALUES(?,?,?,?)", (w.B, cB, subB, ids["tB"]))
    con.execute("INSERT INTO enrollments(class_id,student_id) VALUES(?,?)", (cB, ids["sB"]))
    con.commit()
    con.close()
    w.ids, w.math, w.ro, w.c9a, w.c9b, w.cB, w.subB, w.app = ids, mathid, roid, c9a, c9b, cB, subB, a
    a.world = w
    return a


@pytest.fixture()
def world(app):
    return app.world


def login(app, who, password=PW):
    c = app.test_client()
    email = who if "@" in who else f"{who}@a.test"
    if who in ("adminB", "tB", "sB"):
        email = f"{who}@b.test"
    r = c.get("/login")
    tok = re.search(r'name="_csrf" value="([^"]+)"', r.text).group(1)
    r = c.post("/login", data={"email": email, "password": password, "_csrf": tok})
    assert r.status_code == 302, r.status_code
    return c


def csrf(c, url="/settings"):
    r = c.get(url)
    return re.search(r'<meta name="csrf" content="([^"]+)"', r.text).group(1)


def post(c, url, data=None, **kw):
    d = dict(data or {})
    d["_csrf"] = csrf(c)
    return c.post(url, data=d, **kw)


def q(app, sql, *args):
    con = dbm.connect(app.config["DATABASE"])
    rows = con.execute(sql, args).fetchall()
    con.close()
    return rows
