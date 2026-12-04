"""Clearly-labelled DEMO data. Everything created here has users.is_demo=1 and demo.erezulte.ro e-mail addresses.
Never run against a production database (manage.py refuses unless EREZULTE_ALLOW_DEMO=1 or the DB is empty)."""
import json
import random
from datetime import date, timedelta

from .db import connect
from .security import hash_pw
from .grades import DEFAULT_RULES

DEMO_PASSWORD = "Demo-Parola-2026"
PERIODS = [("08:00", "08:50"), ("09:00", "09:50"), ("10:00", "10:50"), ("11:00", "11:50"), ("12:00", "12:50"), ("13:00", "13:50")]
SUBJECTS = [("Matematică", "#6366f1", 1, "matematica"), ("Limba și literatura română", "#ef4444", 1, "romana"), ("Limba engleză", "#10b981", 0, "engleza"),
            ("Istorie", "#f59e0b", 0, "istorie"), ("Fizică", "#06b6d4", 0, "fizica"), ("Biologie", "#84cc16", 0, "biologie"),
            ("Informatică", "#8b5cf6", 0, "informatica"), ("Educație fizică", "#64748b", 0, "sport")]
TEACHERS = [("Elena", "Popescu"), ("Mihai", "Ionescu"), ("Andrea", "Kovács"), ("Radu", "Marinescu"), ("Réka", "Nagy"), ("Ioana", "Dumitru"), ("Bogdan", "Stan"), ("Zoltán", "Szabó")]
FIRST = ["Andrei", "Maria", "Luca", "Sofia", "Dávid", "Eszter", "Matei", "Ana", "Bence", "Lilla", "Tudor", "Irina", "Máté", "Anna", "Vlad", "Elena", "Ádám", "Nóra", "David", "Teodora", "Gábor", "Alexia", "Darius", "Karina"]
LAST = ["Pop", "Rusu", "Moldovan", "Tóth", "Varga", "Lungu", "Barbu", "Kiss", "Munteanu", "Horváth", "Crișan", "Szilágyi", "Dobre", "Farkas", "Ene", "Balogh"]


def make_school(con, name="Școala Demo", slug="demo", rules=None, city="Cluj-Napoca"):
    r = dict(DEFAULT_RULES)
    r.update(rules or {})
    return con.execute("INSERT INTO schools(name,slug,city,rules) VALUES(?,?,?,?)", (name, slug, city, json.dumps(r))).lastrowid


def make_user(con, school_id, role, email, first, last, password=DEMO_PASSWORD, lang="ro", demo=1):
    return con.execute("INSERT INTO users(school_id,role,email,password_hash,first_name,last_name,lang,is_demo) VALUES(?,?,?,?,?,?,?,?)",
                       (school_id, role, email, hash_pw(password), first, last, lang, demo)).lastrowid


def make_year(con, school_id, name="2026/2027", start="2026-09-07", sem2="2027-02-01", end="2027-06-18"):
    return con.execute("INSERT INTO academic_years(school_id,name,start_date,sem2_start,end_date,active) VALUES(?,?,?,?,?,1)",
                       (school_id, name, start, sem2, end)).lastrowid


def seed_demo(path):
    con = connect(path)
    if con.execute("SELECT COUNT(*) FROM schools").fetchone()[0]:
        con.close()
        return False
    rnd = random.Random(2026)
    sid = make_school(con, "Liceul Teoretic DEMO (date fictive)", "demo-liceu")
    year = make_year(con, sid)
    admin = make_user(con, sid, "admin", "admin@demo.erezulte.ro", "Carmen", "Administrator")
    subj, teach = [], []
    for i, (n, c, th, slug) in enumerate(SUBJECTS):
        subj.append(con.execute("INSERT INTO subjects(school_id,name,color,has_thesis) VALUES(?,?,?,?)", (sid, n, c, th)).lastrowid)
        f, l = TEACHERS[i]
        teach.append(make_user(con, sid, "teacher", f"profesor.{slug}@demo.erezulte.ro", f, l, lang="hu" if f in ("Andrea", "Réka", "Zoltán") else "ro"))
    classes = []
    for ci, (name, lvl) in enumerate([("9A", 9), ("9B", 9), ("10A", 10)]):
        cid = con.execute("INSERT INTO classes(school_id,year_id,name,grade_level,homeroom_teacher_id) VALUES(?,?,?,?,?)", (sid, year, name, lvl, teach[ci])).lastrowid
        classes.append(cid)
        for si in range(len(subj)):
            con.execute("INSERT INTO teaching(school_id,class_id,subject_id,teacher_id) VALUES(?,?,?,?)", (sid, cid, subj[si], teach[si]))
        for wd in range(1, 6):
            for p in range(6):
                k = ((wd - 1) * 6 + p + ci * 3) % 8
                st, en = PERIODS[p]
                con.execute("INSERT INTO lessons(school_id,class_id,subject_id,teacher_id,weekday,period,start_time,end_time,room) VALUES(?,?,?,?,?,?,?,?,?)",
                            (sid, cid, subj[k], teach[k], wd, p + 1, st, en, str(101 + k + ci * 10)))
    # students / parents
    students, n = [], 0
    for ci, cid in enumerate(classes):
        for _ in range([12, 10, 8][ci]):
            n += 1
            f, l = FIRST[(n * 5) % len(FIRST)], LAST[(n * 7) % len(LAST)]
            uid = make_user(con, sid, "student", f"elev{n}@demo.erezulte.ro", f, l, lang="hu" if f in ("Dávid", "Eszter", "Bence", "Lilla", "Máté", "Anna", "Ádám", "Nóra", "Gábor") else "ro")
            con.execute("INSERT INTO enrollments(class_id,student_id) VALUES(?,?)", (cid, uid))
            students.append((uid, cid, rnd.uniform(5.6, 9.6)))
            pid = make_user(con, sid, "parent", f"parinte{n}@demo.erezulte.ro", "Părinte" if lang_ro(f) else "Szülő", l)
            con.execute("INSERT INTO parent_links(parent_id,student_id) VALUES(?,?)", (pid, uid))
    # parent 1 has two children (sibling switcher demo)
    p1 = con.execute("SELECT id FROM users WHERE email='parinte1@demo.erezulte.ro'").fetchone()[0]
    con.execute("INSERT OR IGNORE INTO parent_links(parent_id,student_id) VALUES(?,?)", (p1, students[1][0]))
    # grades Sep 14 - Dec 4
    kinds = ["oral", "written", "test", "oral", "written"]
    cur = date(2026, 9, 14)
    days = []
    while cur <= date(2026, 12, 4):
        if cur.weekday() < 5:
            days.append(cur)
        cur += timedelta(days=1)
    for uid, cid, skill in students:
        for si, sj in enumerate(subj):
            for _ in range(rnd.randint(3, 6)):
                v = max(1, min(10, round(rnd.gauss(skill, 1.3))))
                con.execute("""INSERT INTO grades(school_id,student_id,class_id,subject_id,teacher_id,kind,value,weight,date,semester)
                               VALUES(?,?,?,?,?,?,?,?,?,1)""", (sid, uid, cid, sj, teach[si], rnd.choice(kinds), v, 1, rnd.choice(days).isoformat()))
        for _ in range(rnd.randint(0, 6)):
            si = rnd.randrange(len(subj))
            con.execute("INSERT OR IGNORE INTO attendance(school_id,student_id,class_id,subject_id,date,period,status,created_by) VALUES(?,?,?,?,?,?,?,?)",
                        (sid, uid, cid, subj[si], rnd.choice(days).isoformat(), rnd.randint(1, 6), rnd.choice(["excused", "excused", "unexcused", "late"]), teach[si]))
    # homework, exams, materials, announcements, events
    for ci, cid in enumerate(classes):
        for si in (0, 1, 2):
            con.execute("INSERT INTO homework(school_id,class_id,subject_id,teacher_id,title,description,due_date) VALUES(?,?,?,?,?,?,?)",
                        (sid, cid, subj[si], teach[si], ["Exerciții pagina 84", "Compunere: toamna", "Essay: my school"][si], "Temă demonstrativă.", "2026-12-0%d" % (7 + si) if si < 2 else "2026-12-11"))
        for si, d in ((0, "2026-12-09"), (4, "2026-12-14")):
            con.execute("INSERT INTO exams(school_id,class_id,subject_id,teacher_id,title,date,kind) VALUES(?,?,?,?,?,?,'test')",
                        (sid, cid, subj[si], teach[si], ["Test capitolul 3", "Test mecanică"][0 if si == 0 else 1], d))
        con.execute("INSERT INTO materials(school_id,class_id,subject_id,teacher_id,title,description) VALUES(?,?,?,?,?,?)",
                    (sid, cid, subj[0], teach[0], "Formule utile", "Material demonstrativ (fără fișier)."))
    con.execute("INSERT INTO announcements(school_id,author_id,title,body,audience,important) VALUES(?,?,?,?,'all',1)",
                (sid, admin, "Ședință cu părinții", "Ședința cu părinții va avea loc joi, 10 decembrie, ora 18:00. (Anunț demonstrativ)"))
    for t_, d, e, k in (("Ziua Națională a României", "2026-12-01", None, "holiday"), ("Vacanța de iarnă", "2026-12-22", "2027-01-06", "holiday"), ("Ședință cu părinții", "2026-12-10", None, "meeting")):
        con.execute("INSERT INTO events(school_id,title,date,end_date,kind) VALUES(?,?,?,?,?)", (sid, t_, d, e, k))
    con.commit()
    con.close()
    return True


def lang_ro(first):
    return first not in ("Dávid", "Eszter", "Bence", "Lilla", "Máté", "Anna", "Ádám", "Nóra", "Gábor")
