import re
from conftest import login, post, q, csrf, PW
from erezulte.security import totp_now


def raw_login(app, email, pw):
    c = app.test_client()
    tok = re.search(r'name="_csrf" value="([^"]+)"', c.get("/login").text).group(1)
    return c, c.post("/login", data={"email": email, "password": pw, "_csrf": tok})


def test_wrong_password_and_unknown_user_look_identical(app):
    _, r1 = raw_login(app, "s1@a.test", "nope")
    _, r2 = raw_login(app, "ghost@a.test", "nope")
    assert r1.status_code == r2.status_code == 401
    norm = lambda t: re.sub(r'(value|content)="[A-Za-z0-9_-]{20,}"', "", t)
    assert norm(r1.text) == norm(r2.text)


def test_lockout_after_five_failures_even_with_correct_password(app, world):
    for _ in range(5):
        raw_login(app, "s1@a.test", "wrong")
    _, r = raw_login(app, "s1@a.test", PW)
    assert r.status_code == 401
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action='login_failed'")[0]["c"] == 5


def test_login_requires_csrf(app):
    r = app.test_client().post("/login", data={"email": "s1@a.test", "password": PW})
    assert r.status_code == 400


def test_open_redirect_is_blocked(app):
    c = app.test_client()
    tok = re.search(r'name="_csrf" value="([^"]+)"', c.get("/login?next=//evil.com").text).group(1)
    r = c.post("/login?next=//evil.com", data={"email": "s1@a.test", "password": PW, "_csrf": tok})
    assert r.status_code == 302 and "evil.com" not in r.headers["Location"]


def test_logout_destroys_session(app):
    c = login(app, "s1")
    assert c.get("/dashboard").status_code == 200
    post(c, "/logout")
    assert c.get("/dashboard").status_code == 302


def test_deactivated_user_loses_access_immediately(app, world):
    s = login(app, "s1")
    admin = login(app, "adminA")
    post(admin, "/admin/users", {"action": "toggle", "id": world.ids["s1"]})
    assert s.get("/dashboard").status_code == 302
    _, r = raw_login(app, "s1@a.test", PW)
    assert r.status_code == 401


def test_password_policy_and_change_revokes_other_sessions(app):
    c1, c2 = login(app, "s1"), login(app, "s1")
    r = post(c1, "/settings", {"action": "password", "current": PW, "password": "short", "password2": "short"})
    assert r.status_code == 200 and b"alert bad" in r.data
    r = post(c1, "/settings", {"action": "password", "current": PW, "password": "alllowercase123", "password2": "alllowercase123"})
    assert b"alert bad" in r.data
    r = post(c1, "/settings", {"action": "password", "current": "wrong", "password": "Brand-New-Pass-1", "password2": "Brand-New-Pass-1"})
    assert b"alert bad" in r.data
    r = post(c1, "/settings", {"action": "password", "current": PW, "password": "Brand-New-Pass-1", "password2": "Brand-New-Pass-1"})
    assert r.status_code == 302
    assert c1.get("/dashboard").status_code == 200           # current session survives
    assert c2.get("/dashboard").status_code == 302           # other device signed out
    _, r = raw_login(app, "s1@a.test", "Brand-New-Pass-1")
    assert r.status_code == 302


def test_two_factor_flow(app):
    c = login(app, "t1")
    post(c, "/settings", {"action": "2fa_start"})
    secret = q(app, "SELECT totp_secret FROM users WHERE email='t1@a.test'")[0]["totp_secret"]
    assert post(c, "/settings", {"action": "2fa_confirm", "code": "000000"}).status_code == 200      # wrong code -> error page
    assert q(app, "SELECT totp_enabled FROM users WHERE email='t1@a.test'")[0]["totp_enabled"] == 0
    assert post(c, "/settings", {"action": "2fa_confirm", "code": totp_now(secret)}).status_code == 302
    # new login: password alone is not enough
    c2, r = raw_login(app, "t1@a.test", PW)
    assert r.status_code == 302 and "/login/2fa" in r.headers["Location"]
    assert c2.get("/dashboard").status_code == 302 and "/login" in c2.get("/dashboard").headers["Location"]     # half-authenticated
    assert c2.get("/grades").status_code == 302
    tok = re.search(r'name="_csrf" value="([^"]+)"', c2.get("/login/2fa").text)
    bad = c2.post("/login/2fa", data={"code": "123456", "_csrf": c2.get("/login/2fa") and re.search(r'name="_csrf" value="([^"]+)"', c2.get("/login/2fa").text).group(1)})
    assert bad.status_code == 401
    tok = re.search(r'name="_csrf" value="([^"]+)"', c2.get("/login/2fa").text).group(1)
    ok = c2.post("/login/2fa", data={"code": totp_now(secret), "_csrf": tok})
    assert ok.status_code == 302 and c2.get("/dashboard").status_code == 200


def test_password_reset_is_single_use_and_revokes_sessions(app):
    s = login(app, "s1")
    c = app.test_client()
    tok = re.search(r'name="_csrf" value="([^"]+)"', c.get("/forgot").text).group(1)
    r1 = c.post("/forgot", data={"email": "s1@a.test", "_csrf": tok})
    c.get("/forgot")
    r2 = c.post("/forgot", data={"email": "nobody@a.test", "_csrf": tok})
    assert r1.status_code == r2.status_code == 200 and r1.text.count("alert ok") == r2.text.count("alert ok")     # no account enumeration
    link = q(app, "SELECT body FROM email_outbox")[0]["body"]
    path = "/" + link.split("/", 3)[3]
    rt = c.get(path)
    assert rt.status_code == 200
    tok = re.search(r'name="_csrf" value="([^"]+)"', rt.text).group(1)
    assert c.post(path, data={"password": "Another-Strong-9", "password2": "Another-Strong-9", "_csrf": tok}).status_code == 302
    assert c.get(path).status_code == 404                                  # token is used up
    assert s.get("/dashboard").status_code == 302                          # old sessions revoked
    assert raw_login(app, "s1@a.test", "Another-Strong-9")[1].status_code == 302


def test_sessions_page_and_revoke(app):
    a, b = login(app, "s1"), login(app, "s1")
    sid = q(app, "SELECT id FROM sessions ORDER BY id")[0]["id"]
    post(b, "/settings", {"action": "revoke", "sid": sid})
    assert a.get("/dashboard").status_code == 302 and b.get("/dashboard").status_code == 200


def test_cannot_revoke_someone_elses_session(app):
    a, b = login(app, "s1"), login(app, "s2")
    sid = q(app, "SELECT id FROM sessions WHERE user_id=(SELECT id FROM users WHERE email='s1@a.test')")[0]["id"]
    post(b, "/settings", {"action": "revoke", "sid": sid})
    assert a.get("/dashboard").status_code == 200


def test_language_theme_and_gdpr_export(app, world):
    c = login(app, "s1")
    post(c, "/settings", {"action": "profile", "lang": "hu", "theme": "dark"})
    assert q(app, "SELECT lang,theme FROM users WHERE email='s1@a.test'")[0]["lang"] == "hu"
    html = c.get("/dashboard").text
    assert 'lang="hu"' in html and "Irányítópult" in html and 'data-pref="dark"' in html
    data = c.get("/settings/export").json
    assert data["profile"]["email"] == "s1@a.test" and "password_hash" not in str(data) and "totp" not in str(data)
    assert post(c, "/settings", {"action": "profile", "lang": "xx", "theme": "dark"}).status_code in (200, 302)
    assert q(app, "SELECT lang FROM users WHERE email='s1@a.test'")[0]["lang"] == "hu"
