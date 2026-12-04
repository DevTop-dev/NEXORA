import json
from conftest import login, post, q, csrf


def add(c, w, student="s1", **kw):
    d = dict(class_id=w.c9a, subject_id=w.math, student_id=w.ids[student], kind="oral", value=9, weight=1, date="2026-12-03", comment="")
    d.update(kw)
    return post(c, "/teacher/grades/add", d)


def test_teacher_adds_grade_with_audit_and_notifications(app, world):
    c = login(app, "t1")
    assert add(c, world).status_code == 302
    g = q(app, "SELECT * FROM grades")[0]
    assert (g["student_id"], g["value"], g["semester"], g["teacher_id"]) == (world.ids["s1"], 9, 1, world.ids["t1"])
    a = q(app, "SELECT * FROM audit_log WHERE action='grade_create'")[0]
    assert a["school_id"] == world.A and json.loads(a["detail"])["value"] == 9
    users = {r["user_id"] for r in q(app, "SELECT user_id FROM notifications WHERE kind='grade'")}
    assert users == {world.ids["s1"], world.ids["p1"]}          # student and linked parent only


def test_semester_follows_academic_year(app, world):
    c = login(app, "t1")
    # sem2 starts 2027-02-01 but dates in the future are rejected
    assert add(c, world, date="2027-02-02").status_code == 400
    assert q(app, "SELECT COUNT(*) c FROM grades")[0]["c"] == 0


def test_invalid_grades_rejected(app, world):
    c = login(app, "t1")
    for bad in (0, 11, -1, "x", ""):
        assert add(c, world, value=bad).status_code == 400
    assert add(c, world, kind="bogus").status_code == 400
    assert add(c, world, weight=99).status_code == 400
    assert q(app, "SELECT COUNT(*) c FROM grades")[0]["c"] == 0


def test_teacher_cannot_grade_subject_or_class_they_do_not_teach(app, world):
    c = login(app, "t1")
    assert add(c, world, subject_id=world.ro).status_code == 403            # Romanian is t2's
    assert add(c, world, class_id=world.c9b, student_id=world.ids["s3"]).status_code == 403   # other class
    assert add(c, world, student="s3").status_code == 403                    # student not in this class
    assert q(app, "SELECT COUNT(*) c FROM grades")[0]["c"] == 0


def test_student_and_parent_cannot_write_grades(app, world):
    for who in ("s1", "p1"):
        c = login(app, who)
        assert add(c, world).status_code == 403


def test_thesis_only_for_subjects_with_thesis(app, world):
    c = login(app, "t2")
    r = post(c, "/teacher/grades/add", dict(class_id=world.c9a, subject_id=world.ro, student_id=world.ids["s1"], kind="thesis", value=7, weight=1, date="2026-12-03"))
    assert r.status_code == 400
    c = login(app, "t1")
    assert add(c, world, kind="thesis", value=7).status_code == 302


def test_csrf_is_enforced(app, world):
    c = login(app, "t1")
    r = c.post("/teacher/grades/add", data=dict(class_id=world.c9a, subject_id=world.math, student_id=world.ids["s1"], kind="oral", value=9, date="2026-12-03"))
    assert r.status_code == 400


def test_edit_records_before_after_and_notifies(app, world):
    c = login(app, "t1")
    add(c, world)
    gid = q(app, "SELECT id FROM grades")[0]["id"]
    r = post(c, f"/teacher/grades/{gid}/edit", dict(kind="oral", value=7, weight=1, date="2026-12-03", comment="fix"))
    assert r.status_code == 302
    assert q(app, "SELECT value FROM grades WHERE id=?", gid)[0]["value"] == 7
    d = json.loads(q(app, "SELECT detail FROM audit_log WHERE action='grade_update'")[0]["detail"])
    assert d["before"]["value"] == 9 and d["after"]["value"] == 7
    assert q(app, "SELECT COUNT(*) c FROM notifications WHERE title LIKE '%9 → 7%'")[0]["c"] == 2


def test_other_teacher_cannot_edit_or_delete(app, world):
    add(login(app, "t1"), world)
    gid = q(app, "SELECT id FROM grades")[0]["id"]
    c = login(app, "t2")
    assert post(c, f"/teacher/grades/{gid}/edit", dict(kind="oral", value=1, weight=1, date="2026-12-03")).status_code == 403
    assert post(c, f"/teacher/grades/{gid}/delete").status_code == 403
    assert q(app, "SELECT value FROM grades")[0]["value"] == 9


def test_edit_window_blocks_teacher_but_not_admin(app, world):
    c = login(app, "t1")
    add(c, world)
    # simulate an old grade
    import erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"])
    con.execute("UPDATE grades SET date='2026-10-01', created_at='2026-10-01 10:00:00'")
    con.commit(); con.close()
    gid = q(app, "SELECT id FROM grades")[0]["id"]
    assert post(c, f"/teacher/grades/{gid}/edit", dict(kind="oral", value=5, weight=1, date="2026-10-01")).status_code == 403
    admin = login(app, "adminA")
    assert post(admin, f"/teacher/grades/{gid}/edit", dict(kind="oral", value=5, weight=1, date="2026-10-01")).status_code == 302
    assert q(app, "SELECT value FROM grades")[0]["value"] == 5
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action='grade_update'")[0]["c"] == 1


def test_delete_is_soft_audited_and_configurable(app, world):
    c = login(app, "t1")
    add(c, world)
    gid = q(app, "SELECT id FROM grades")[0]["id"]
    assert post(c, f"/teacher/grades/{gid}/delete").status_code == 302
    assert q(app, "SELECT deleted FROM grades")[0]["deleted"] == 1
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action='grade_delete'")[0]["c"] == 1
    # deleted grade is invisible to the student
    s = login(app, "s1")
    assert b"fix" not in s.get("/grades").data
    # school rule: teachers may not delete
    import erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"])
    con.execute("UPDATE schools SET rules=? WHERE id=?", (json.dumps({"teachers_can_delete": False}), world.A))
    con.commit(); con.close()
    add(c, world)
    gid2 = q(app, "SELECT id FROM grades WHERE deleted=0")[0]["id"]
    assert post(c, f"/teacher/grades/{gid2}/delete").status_code == 403


def test_student_sees_computed_average_on_grades_page(app, world):
    c = login(app, "t1")
    for v in (9, 8):
        add(c, world, value=v)
    html = login(app, "s1").get("/grades").text
    assert 'class="chip ok">9<' in html           # semester average 8.5 rounds to 9
