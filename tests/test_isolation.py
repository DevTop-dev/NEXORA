"""Data isolation + role boundaries: the most important tests in the project."""
import json
from conftest import login, post, q, csrf


def test_unauthenticated_users_are_redirected_and_api_gets_401(app):
    c = app.test_client()
    for url in ("/dashboard", "/grades", "/teacher/classes", "/admin/users", "/messages", "/export/school/performance.pdf"):
        r = c.get(url)
        assert r.status_code == 302 and "/login" in r.headers["Location"], url
    assert c.get("/api/notifications/poll").status_code == 401


def test_role_gates(app):
    s = login(app, "s1")
    for url in ("/teacher/classes", "/admin/users", "/admin/audit", "/teacher/attendance", "/export/school/performance.xlsx"):
        assert s.get(url).status_code == 403, url
    t = login(app, "t1")
    for url in ("/admin/users", "/admin/audit", "/grades", "/attendance", "/export/school/performance.pdf"):
        assert t.get(url).status_code == 403, url
    p = login(app, "p1")
    for url in ("/teacher/classes", "/admin/users"):
        assert p.get(url).status_code == 403, url


def test_teacher_only_sees_students_of_own_classes(app, world):
    t = login(app, "t1")
    assert t.get(f"/teacher/student/{world.ids['s1']}").status_code == 200
    assert t.get(f"/teacher/student/{world.ids['s3']}").status_code == 403      # 9B student
    assert t.get(f"/teacher/class/{world.c9b}").status_code == 403
    assert t.get(f"/teacher/class/{world.c9b}/gradebook").status_code == 403
    assert t.get(f"/export/student/{world.ids['s3']}.pdf").status_code == 403
    assert t.get(f"/export/class/{world.c9b}.xlsx?subject={world.math}").status_code == 403


def test_teacher_sees_only_their_subject_unless_homeroom(app, world):
    from test_gradebook import add
    add(login(app, "t1"), world, value=9)
    c2 = login(app, "t2")                               # homeroom of 9A, teaches Romanian
    assert b"Math" in c2.get(f"/teacher/student/{world.ids['s1']}").data
    import erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"]); con.execute("UPDATE classes SET homeroom_teacher_id=? WHERE id=?", (world.ids["t3"], world.c9a))
    con.commit(); con.close()
    assert b"Math" not in c2.get(f"/teacher/student/{world.ids['s1']}").data    # no longer homeroom: Romanian only


def test_parent_sees_only_linked_children(app, world):
    p = login(app, "p1")
    assert p.get(f"/export/student/{world.ids['s1']}.pdf").status_code == 200
    assert p.get(f"/export/student/{world.ids['s2']}.pdf").status_code == 403     # classmate, not their child
    assert p.get(f"/export/student/{world.ids['s3']}.pdf").status_code == 403
    assert post(p, f"/child/{world.ids['s3']}").status_code == 403                  # cannot switch to a stranger
    assert p.get(f"/export/student/{world.ids['sB']}.pdf").status_code == 403


def test_parent_has_read_only_homework_access(app, world):
    import erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"])
    hid = con.execute("INSERT INTO homework(school_id,class_id,subject_id,teacher_id,title,due_date) VALUES(?,?,?,?,?,?)",
                      (world.A, world.c9a, world.math, world.ids["t1"], "HW", "2026-12-20")).lastrowid
    con.commit(); con.close()
    p = login(app, "p1")
    assert p.get(f"/homework/{hid}").status_code == 200
    assert post(p, f"/homework/{hid}", {"text": "parent cheating"}).status_code == 403
    # a student of another class cannot open it
    assert login(app, "s3").get(f"/homework/{hid}").status_code == 404


def test_student_cannot_submit_for_someone_else(app, world):
    import erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"])
    hid = con.execute("INSERT INTO homework(school_id,class_id,subject_id,teacher_id,title,due_date) VALUES(?,?,?,?,?,?)",
                      (world.A, world.c9a, world.math, world.ids["t1"], "HW", "2026-12-20")).lastrowid
    con.commit(); con.close()
    s1 = login(app, "s1")
    assert post(s1, f"/homework/{hid}", {"text": "my work", "student_id": world.ids["s2"]}).status_code == 302
    rows = q(app, "SELECT student_id FROM submissions")
    assert [r["student_id"] for r in rows] == [world.ids["s1"]]                     # form field is ignored; identity comes from session


def test_cross_school_isolation_for_admin_teacher_and_files(app, world):
    admin = login(app, "adminA")
    # admin of A cannot touch users / classes / grades of B
    assert post(admin, "/admin/users", {"action": "toggle", "id": world.ids["sB"]}).status_code == 404
    assert post(admin, "/admin/users", {"action": "reset", "id": world.ids["tB"]}).status_code == 404
    assert q(app, "SELECT active FROM users WHERE id=?", world.ids["sB"])[0]["active"] == 1
    assert admin.get(f"/teacher/class/{world.cB}").status_code == 404
    assert admin.get(f"/export/student/{world.ids['sB']}.pdf").status_code == 403
    assert admin.get(f"/teacher/student/{world.ids['sB']}").status_code == 403
    assert post(admin, "/admin/classes", {"action": "enroll", "class_id": world.cB, "student_id": world.ids["s1"]}).status_code == 404
    # listings never include the other school
    assert b"sB@b.test" not in admin.get("/admin/users").data
    assert b"School B" not in admin.get("/admin/classes").data
    t = login(app, "t1")
    from test_gradebook import add
    assert add(t, world, class_id=world.cB, student_id=world.ids["sB"]).status_code in (403, 404)


def test_cross_school_audit_log_and_announcements(app, world):
    a, b = login(app, "adminA"), login(app, "adminB")
    post(b, "/announcements", {"title": "Secret B", "body": "only for B", "audience": "all"})
    post(a, "/announcements", {"title": "Only A", "body": "x", "audience": "all"})
    assert b"Secret B" not in a.get("/announcements").data and b"Only A" not in b.get("/announcements").data
    assert b"Secret B" not in login(app, "s1").get("/announcements").data
    assert b"announcement_create" in a.get("/admin/audit").data
    assert "Only A" not in b.get("/admin/audit").text and "Secret B" not in a.get("/admin/audit").text
    assert q(app, "SELECT COUNT(*) c FROM notifications n JOIN users u ON u.id=n.user_id WHERE n.school_id!=u.school_id")[0]["c"] == 0


def test_files_are_never_public_and_follow_their_context(app, world):
    import io
    t = login(app, "t1")
    r = post(t, "/teacher/materials", {"class_id": world.c9a, "subject_id": world.math, "title": "Notes", "file": (io.BytesIO(b"%PDF-1.4 hi"), "notes.pdf")},
             content_type="multipart/form-data")
    assert r.status_code == 302
    fid = q(app, "SELECT id FROM files")[0]["id"]
    assert login(app, "s1").get(f"/files/{fid}").status_code == 200           # class member
    assert login(app, "p1").get(f"/files/{fid}").status_code == 200           # parent of class member
    assert login(app, "s3").get(f"/files/{fid}").status_code == 404           # other class
    assert login(app, "p3").get(f"/files/{fid}").status_code == 404
    assert login(app, "tB").get(f"/files/{fid}").status_code == 404           # other school
    assert login(app, "adminB").get(f"/files/{fid}").status_code == 404
    assert app.test_client().get(f"/files/{fid}").status_code == 302          # anonymous


def test_upload_validation(app, world):
    import io
    t = login(app, "t1")
    bad = post(t, "/teacher/materials", {"class_id": world.c9a, "subject_id": world.math, "title": "x", "file": (io.BytesIO(b"MZ"), "virus.exe")}, content_type="multipart/form-data")
    assert bad.status_code == 400
    big = post(t, "/teacher/materials", {"class_id": world.c9a, "subject_id": world.math, "title": "x", "file": (io.BytesIO(b"0" * (10 * 1024 * 1024 + 5)), "big.pdf")}, content_type="multipart/form-data")
    assert big.status_code in (400, 413)
    assert q(app, "SELECT COUNT(*) c FROM files")[0]["c"] == 0


def test_sensitive_headers_and_no_secrets_in_html(app, world):
    r = login(app, "s1").get("/dashboard")
    assert r.headers["X-Frame-Options"] == "DENY" and "default-src 'self'" in r.headers["Content-Security-Policy"]
    assert "no-cache" in r.headers["Cache-Control"] or "no-store" in r.headers["Cache-Control"]
    html = r.text
    assert "password_hash" not in html and "scrypt" not in html and "totp_secret" not in html
    assert "<script>" not in html.replace("<script src", "")                  # no inline scripts (CSP)


def test_xss_is_escaped(app, world):
    t = login(app, "t1")
    post(t, "/announcements", {"title": "<script>alert(1)</script>", "body": "<img src=x onerror=alert(1)>", "class_id": world.c9a})
    html = login(app, "s1").get("/announcements").text
    assert "<script>alert(1)</script>" not in html and "<img src=x" not in html and "&lt;script&gt;" in html
