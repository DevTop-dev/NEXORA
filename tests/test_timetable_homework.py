import io
from conftest import login, post, q
from erezulte.notify import notify


def test_notifications_never_duplicate(app, world):
    from erezulte import db as dbm
    with app.app_context():
        con = dbm.get_db()
        n1 = notify([world.ids["s1"]], "grade", "Math: 9", dedupe="grade:1", school_id=world.A)
        n2 = notify([world.ids["s1"]], "grade", "Math: 9", dedupe="grade:1", school_id=world.A)
        con.commit()
    assert (n1, n2) == (1, 0)


def test_notification_preferences_and_cross_school_guard(app, world):
    from erezulte import db as dbm
    c = login(app, "s1")
    post(c, "/settings", {"action": "notif", "in_grade": "", "em_grade": "1", "in_homework": "1"})
    with app.app_context():
        assert notify([world.ids["s1"]], "grade", "muted", dedupe="x", school_id=world.A) == 0         # in-app disabled
        assert notify([world.ids["s1"]], "homework", "hw", dedupe="y", school_id=world.A) == 1
        assert notify([world.ids["sB"]], "homework", "leak", dedupe="z", school_id=world.A) == 0       # other tenant refused
        dbm.get_db().commit()
    assert q(app, "SELECT COUNT(*) c FROM email_outbox WHERE subject LIKE '%muted%'")[0]["c"] == 1     # email still queued


def test_mark_read_only_own_notifications(app, world):
    from erezulte import db as dbm
    with app.app_context():
        notify([world.ids["s1"]], "grade", "mine", dedupe="a", school_id=world.A)
        notify([world.ids["s2"]], "grade", "theirs", dedupe="b", school_id=world.A)
        dbm.get_db().commit()
    nid = q(app, "SELECT id FROM notifications WHERE title='theirs'")[0]["id"]
    post(login(app, "s1"), "/notifications/read", {"id": nid})
    assert q(app, "SELECT read_at FROM notifications WHERE id=?", nid)[0]["read_at"] is None
    r = login(app, "s1").get("/api/notifications/poll").json
    assert r["unread"] == 1 and [i["title"] for i in r["items"]] == ["mine"]


def lesson_id(app, world, subj):
    return q(app, "SELECT id FROM lessons WHERE subject_id=?", subj)[0]["id"]


def test_timetable_conflicts_are_detected(app, world):
    a = login(app, "adminA")
    add = lambda cid, subj, wd, per, st, en, room="": post(a, "/admin/timetable", {"action": "add", "class_id": cid, "subject_id": subj, "weekday": wd, "period": per, "start_time": st, "end_time": en, "room": room})
    assert add(world.c9b, world.math, 1, 1, "08:00", "08:50", "20").status_code == 302          # t3 teaches 9B Math Monday 1st period
    r = add(world.c9b, world.ro, 1, 2, "08:30", "09:20", "21")                                  # t3 again, overlapping time -> teacher busy
    assert r.status_code == 200 and b"alert bad" in r.data
    r = add(world.c9b, world.ro, 1, 1, "10:00", "10:50")                                         # same period already used by this class
    assert r.status_code == 200 and b"alert bad" in r.data
    r = add(world.c9a, world.math, 1, 5, "08:10", "08:40", "101")                                # room 101 busy Monday morning (9A Math lesson)
    assert r.status_code == 200 and b"alert bad" in r.data
    assert add(world.c9b, world.ro, 1, 3, "10:00", "10:50", "22").status_code == 302             # no conflict
    assert q(app, "SELECT COUNT(*) c FROM lessons WHERE class_id=?", world.c9b)[0]["c"] == 2


def test_schedule_change_notifies_everyone_affected_once(app, world):
    a = login(app, "adminA")
    lid = lesson_id(app, world, world.math)
    data = {"action": "change", "lesson_id": lid, "date": "2026-12-07", "kind": "substitute", "substitute_teacher_id": world.ids["t3"], "note": "Sick leave"}
    assert post(a, "/admin/timetable", data).status_code == 302
    assert post(a, "/admin/timetable", data).status_code == 302                                    # same change again
    got = {r["user_id"] for r in q(app, "SELECT user_id FROM notifications WHERE kind='schedule'")}
    assert got == {world.ids[k] for k in ("s1", "s2", "p1", "t1", "t3")}                           # class, parents, both teachers; NOT 9B / other parents
    assert q(app, "SELECT COUNT(*) c FROM notifications WHERE kind='schedule'")[0]["c"] == 5       # no duplicates
    s = login(app, "s1").get("/timetable?view=day&date=2026-12-07").text
    assert "Tex" in s and "chip warn" in s
    t3 = login(app, "t3").get("/timetable?view=day&date=2026-12-07").text
    assert "Math" in t3
    t1 = login(app, "t1").get("/timetable?view=day&date=2026-12-07").text
    assert "Math" not in t1                                                                        # covered by substitute


def test_cancelled_lesson_and_validation(app, world):
    a = login(app, "adminA")
    lid = lesson_id(app, world, world.ro)
    assert post(a, "/admin/timetable", {"action": "change", "lesson_id": lid, "date": "2026-12-08", "kind": "cancelled"}).status_code == 400    # Tuesday, lesson is Monday
    assert post(a, "/admin/timetable", {"action": "change", "lesson_id": lid, "date": "2026-11-30", "kind": "cancelled"}).status_code == 400    # past
    assert post(a, "/admin/timetable", {"action": "change", "lesson_id": lid, "date": "2026-12-14", "kind": "cancelled"}).status_code == 302
    assert "chip bad" in login(app, "p1").get("/timetable?view=day&date=2026-12-14").text
    assert post(a, "/admin/timetable", {"action": "change", "lesson_id": lid, "date": "2026-12-14", "kind": "substitute", "substitute_teacher_id": world.ids["s1"]}).status_code == 400


def test_homework_flow_end_to_end(app, world):
    t = login(app, "t1")
    r = post(t, "/teacher/homework", {"class_id": world.c9a, "subject_id": world.math, "title": "Ex 5", "description": "do it", "due_date": "2026-12-10",
                                     "file": (io.BytesIO(b"%PDF-1.4"), "task.pdf")}, content_type="multipart/form-data")
    assert r.status_code == 302
    hid = q(app, "SELECT id FROM homework")[0]["id"]
    assert {r_["user_id"] for r_ in q(app, "SELECT user_id FROM notifications WHERE kind='homework'")} == {world.ids[k] for k in ("s1", "s2", "p1")}
    assert post(t, "/teacher/homework", {"class_id": world.c9a, "subject_id": world.math, "title": "late", "due_date": "2026-01-01"}).status_code == 400   # past deadline
    s = login(app, "s1")
    assert "Ex 5" in s.get("/homework").text
    r = post(s, f"/homework/{hid}", {"text": "my answer", "file": (io.BytesIO(b"hello"), "answer.txt")}, content_type="multipart/form-data")
    assert r.status_code == 302
    sub = q(app, "SELECT * FROM submissions")[0]
    assert sub["student_id"] == world.ids["s1"] and sub["status"] == "submitted"
    assert q(app, "SELECT COUNT(*) c FROM notifications WHERE user_id=? AND kind='homework' AND title LIKE '%Ex 5'", world.ids["t1"])[0]["c"] == 1
    # teacher grades and pushes to gradebook (idempotent)
    for _ in range(2):
        assert post(t, f"/teacher/homework/{hid}", {"sub_id": sub["id"], "grade": 9, "feedback": "Well done", "to_gradebook": "1"}).status_code == 302
    assert q(app, "SELECT COUNT(*) c FROM grades WHERE kind='homework'")[0]["c"] == 1
    page = s.get(f"/homework/{hid}").text
    assert "Well done" in page and "textarea" not in page                   # graded -> no more editing
    assert post(s, f"/homework/{hid}", {"text": "tamper"}).status_code == 400
    assert "Ex 5" in login(app, "p1").get("/homework").text
    # another teacher cannot review it
    assert login(app, "t2").get(f"/teacher/homework/{hid}").status_code == 404
    # submission file is visible to its student, the teacher and the parent but not to classmates
    fid = sub["file_id"]
    assert login(app, "s1").get(f"/files/{fid}").status_code == 200 and t.get(f"/files/{fid}").status_code == 200
    assert login(app, "p1").get(f"/files/{fid}").status_code == 200
    assert login(app, "s2").get(f"/files/{fid}").status_code == 404


def test_exam_scheduling_rules(app, world):
    t = login(app, "t1")
    ok = {"class_id": world.c9a, "subject_id": world.math, "title": "Test 1", "date": "2026-12-09", "kind": "test"}
    assert post(t, "/teacher/exams", ok).status_code == 302
    r = post(login(app, "t2"), "/teacher/exams", {**ok, "subject_id": world.ro, "title": "Test RO"})
    assert r.status_code == 200 and b"alert bad" in r.data                                      # one written test per class per day
    assert post(t, "/teacher/exams", {**ok, "title": "Sat", "date": "2026-12-12"}).status_code == 200   # weekend
    assert post(t, "/teacher/exams", {**ok, "subject_id": world.ro, "title": "x", "date": "2026-12-16"}).status_code == 403   # not their subject
    assert "Test 1" in login(app, "s1").get("/exams").text and "Test 1" in login(app, "p1").get("/exams").text
    assert "Test 1" not in login(app, "s3").get("/exams").text
    assert q(app, "SELECT COUNT(*) c FROM notifications WHERE kind='exam'")[0]["c"] == 3
