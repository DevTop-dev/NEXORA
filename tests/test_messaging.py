from conftest import login, post, q


def new(c, to, body="hello", **kw):
    data = {"to": to if isinstance(to, list) else [to], "body": body}
    data.update(kw)
    return post(c, "/messages/new", data)


def test_parent_can_message_teacher_of_their_child_only(app, world):
    p = login(app, "p1")
    assert new(p, world.ids["t1"]).status_code == 302                  # teaches 9A
    assert new(p, world.ids["t2"]).status_code == 302                  # homeroom of 9A
    assert new(p, world.ids["t3"]).status_code == 403                  # teaches only 9B
    assert new(p, world.ids["s2"]).status_code == 403                  # no parent -> student chats
    assert new(p, world.ids["tB"]).status_code == 403                  # other school
    assert q(app, "SELECT COUNT(*) c FROM threads")[0]["c"] == 2


def test_student_rules_for_minors(app, world):
    s = login(app, "s1")
    assert new(s, world.ids["t1"]).status_code == 302
    assert new(s, world.ids["s2"]).status_code == 403                  # no student-student DMs by default
    assert new(s, [world.ids["t1"], world.ids["t2"]]).status_code == 403   # students cannot open group chats
    assert new(s, world.ids["p1"]).status_code == 403                  # no parent/other-user chats
    assert new(s, world.ids["t3"]).status_code == 403
    # admin can allow student-student messaging per school rules
    import json, erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"]); con.execute("UPDATE schools SET rules=? WHERE id=?", (json.dumps({"students_can_message_students": True}), world.A)); con.commit(); con.close()
    assert new(s, world.ids["s2"]).status_code == 302
    assert new(s, world.ids["s3"]).status_code == 403                  # still only classmates


def test_school_policy_switch_disables_parent_teacher_messages(app, world):
    import json, erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"]); con.execute("UPDATE schools SET rules=? WHERE id=?", (json.dumps({"parents_can_message_teachers": False}), world.A)); con.commit(); con.close()
    assert new(login(app, "p1"), world.ids["t1"]).status_code == 403


def test_teacher_group_and_class_scope(app, world):
    t = login(app, "t1")
    assert new(t, [world.ids["s1"], world.ids["s2"], world.ids["p1"]], title="Math club").status_code == 302
    assert q(app, "SELECT kind, title FROM threads")[0]["kind"] == "group"
    assert new(t, world.ids["s3"]).status_code == 403                  # 9B student, not their class
    assert new(t, world.ids["sB"]).status_code == 403


def test_only_members_can_read_or_post_in_thread(app, world):
    new(login(app, "p1"), world.ids["t1"], "private question")
    tid = q(app, "SELECT id FROM threads")[0]["id"]
    assert login(app, "t1").get(f"/messages/{tid}").status_code == 200
    assert b"private question" in login(app, "p1").get(f"/messages/{tid}").data
    for who in ("s1", "t2", "p3", "adminA", "adminB"):
        c = login(app, who)
        assert c.get(f"/messages/{tid}").status_code == 404
        assert post(c, f"/messages/{tid}", {"body": "intrusion"}).status_code == 404
    assert q(app, "SELECT COUNT(*) c FROM messages")[0]["c"] == 1


def test_direct_thread_is_reused_read_status_and_notifications(app, world):
    p, t = login(app, "p1"), login(app, "t1")
    new(p, world.ids["t1"], "one")
    new(p, world.ids["t1"], "two")
    assert q(app, "SELECT COUNT(*) c FROM threads")[0]["c"] == 1 and q(app, "SELECT COUNT(*) c FROM messages")[0]["c"] == 2
    assert q(app, "SELECT COUNT(*) c FROM notifications WHERE kind='message' AND user_id=?", world.ids["t1"])[0]["c"] == 2
    assert b'class="badge">2<' in t.get("/messages").data          # unread counter
    tid = q(app, "SELECT id FROM threads")[0]["id"]
    t.get(f"/messages/{tid}")
    assert b'class="badge">2<' not in t.get("/messages").data      # read
    assert "✓✓" in p.get(f"/messages/{tid}").text                   # sender sees read receipt


def test_search_conversations(app, world):
    p = login(app, "p1")
    new(p, world.ids["t1"], "about the field trip")
    new(p, world.ids["t2"], "grade question")
    html = p.get("/messages?q=field").text
    assert "field trip" in html and "grade question" not in html
    assert "TOM" not in p.get("/messages?q=zzzz").text


def test_rate_limit_blocks_flooding(app, world):
    s = login(app, "s1")
    codes = [new(s, world.ids["t1"], f"m{i}").status_code for i in range(25)]
    assert codes.count(302) == 20 and codes[-1] == 400
