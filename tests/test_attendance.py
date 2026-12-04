from conftest import login, post, q


def mark(c, w, cid=None, subj=None, date="2026-12-03", period=1, **marks):
    d = {"class_id": cid or w.c9a, "subject_id": subj or w.math, "date": date, "period": period}
    for k, v in marks.items():
        d[f"st_{w.ids[k]}"] = v
    return post(c, "/teacher/attendance", d)


def test_mark_absent_creates_record_audit_and_notifications(app, world):
    c = login(app, "t1")
    assert mark(c, world, s1="unexcused", s2="present").status_code == 302
    rows = q(app, "SELECT * FROM attendance")
    assert len(rows) == 1 and rows[0]["student_id"] == world.ids["s1"] and rows[0]["status"] == "unexcused"
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action='attendance_create'")[0]["c"] == 1
    assert {r["user_id"] for r in q(app, "SELECT user_id FROM notifications WHERE kind='absence'")} == {world.ids["s1"], world.ids["p1"]}


def test_resubmitting_same_sheet_is_idempotent_no_duplicate_notifications(app, world):
    c = login(app, "t1")
    for _ in range(3):
        mark(c, world, s1="unexcused")
    assert q(app, "SELECT COUNT(*) c FROM attendance")[0]["c"] == 1
    assert q(app, "SELECT COUNT(*) c FROM notifications WHERE kind='absence'")[0]["c"] == 2     # student + parent, once


def test_present_removes_absence(app, world):
    c = login(app, "t1")
    mark(c, world, s1="late")
    mark(c, world, s1="present")
    assert q(app, "SELECT COUNT(*) c FROM attendance")[0]["c"] == 0
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action='attendance_remove'")[0]["c"] == 1


def test_teacher_must_teach_the_class_and_subject(app, world):
    c = login(app, "t1")
    assert mark(c, world, subj=world.ro, s1="unexcused").status_code == 403
    assert mark(c, world, cid=world.c9b, s1="unexcused").status_code == 403
    assert q(app, "SELECT COUNT(*) c FROM attendance")[0]["c"] == 0


def test_future_dates_and_bad_status_rejected(app, world):
    c = login(app, "t1")
    assert mark(c, world, date="2026-12-10", s1="unexcused").status_code == 400
    assert mark(c, world, s1="bogus").status_code == 400
    assert mark(c, world, period=99, s1="unexcused").status_code == 400


def test_only_homeroom_teacher_can_excuse_others_absences(app, world):
    mark(login(app, "t1"), world, s1="unexcused")
    # t2 is homeroom of 9A and teaches Romanian; same slot/period
    c2 = login(app, "t2")
    mark(c2, world, subj=world.ro, s1="excused")
    assert q(app, "SELECT status FROM attendance")[0]["status"] == "excused"
    # a non-homeroom teacher cannot turn someone else's absence into an excused one
    mark(login(app, "t2"), world, subj=world.ro, s2="unexcused")
    import erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"]); con.execute("UPDATE classes SET homeroom_teacher_id=? WHERE id=?", (world.ids["t3"], world.c9a)); con.commit(); con.close()
    mark(login(app, "t1"), world, s2="excused")
    assert q(app, "SELECT status FROM attendance WHERE student_id=?", world.ids["s2"])[0]["status"] == "unexcused"


def test_student_cannot_mark_attendance(app, world):
    assert mark(login(app, "s1"), world, s1="present").status_code == 403


def test_student_sees_own_absences_only(app, world):
    mark(login(app, "t1"), world, s1="unexcused", s2="unexcused")
    html = login(app, "s1").get("/attendance").text
    assert html.count("Math") >= 1
    assert q(app, "SELECT COUNT(*) c FROM attendance")[0]["c"] == 2
    s2 = login(app, "s2").get("/attendance").text
    assert "chip bad" in s2
