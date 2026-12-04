import io
import json
import re
from conftest import login, post, q, PW
from test_gradebook import add


def test_admin_creates_user_with_temp_password_and_audit(app, world):
    a = login(app, "adminA")
    r = post(a, "/admin/users", {"action": "create", "role": "student", "email": "new@a.test", "first_name": "New", "last_name": "Kid", "class_id": world.c9a, "lang": "hu"})
    assert r.status_code == 200 and b"alert ok" in r.data
    pw = re.search(r"<code[^>]*>([^<]+)</code></div>", r.text).group(1)
    u = q(app, "SELECT * FROM users WHERE email='new@a.test'")[0]
    assert u["school_id"] == world.A and u["role"] == "student" and u["lang"] == "hu" and u["password_hash"] != pw
    assert q(app, "SELECT COUNT(*) c FROM enrollments WHERE student_id=?", u["id"])[0]["c"] == 1
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action='user_create'")[0]["c"] == 1
    c = login(app, "new@a.test", pw)
    assert c.get("/dashboard").status_code == 200
    dup = post(a, "/admin/users", {"action": "create", "role": "teacher", "email": "NEW@a.test", "first_name": "x", "last_name": "y"})
    assert b"alert bad" in dup.data


def test_changing_grading_rules_changes_averages_and_is_audited(app, world):
    t = login(app, "t1")
    for v in (9, 8):
        add(t, world, value=v)
    s = login(app, "s1")
    assert 'class="chip ok">9<' in s.get("/grades").text                      # 8.5 -> 9
    a = login(app, "adminA")
    base = {"name": "School A", "city": "X", "scale_min": 1, "scale_max": 10, "pass_mark": 5, "thesis_weight": 0.25, "semester_rounding": "two_decimals",
            "annual_rounding": "nearest_int", "min_grades_for_average": 1, "edit_window_days": 7}
    assert post(a, "/admin/school", base).status_code == 302
    assert 'class="chip ok">8.5<' in s.get("/grades").text
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action='school_settings'")[0]["c"] == 1
    bad = post(a, "/admin/school", {**base, "pass_mark": 11})
    assert bad.status_code == 200 and b"alert bad" in bad.data
    assert post(login(app, "t1"), "/admin/school", base).status_code == 403


def test_rules_scale_applies_to_validation(app, world):
    a = login(app, "adminA")
    post(a, "/admin/school", {"name": "School A", "scale_min": 1, "scale_max": 5, "pass_mark": 3, "thesis_weight": 0.25, "semester_rounding": "nearest_int",
                              "annual_rounding": "nearest_int", "min_grades_for_average": 1, "edit_window_days": 7})
    t = login(app, "t1")
    assert add(t, world, value=7).status_code == 400 and add(t, world, value=5).status_code == 302


def test_export_files_are_valid_and_scoped(app, world):
    t = login(app, "t1")
    add(t, world, value=9)
    pdf = t.get(f"/export/student/{world.ids['s1']}.pdf")
    assert pdf.status_code == 200 and pdf.data.startswith(b"%PDF") and "pdf" in pdf.mimetype
    xl = t.get(f"/export/class/{world.c9a}.xlsx?subject={world.math}")
    from openpyxl import load_workbook
    ws = load_workbook(io.BytesIO(xl.data)).active
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0][0] and any(r[0] and "S1" in r[0] for r in rows[1:]) and any(r[1] == "9" for r in rows[1:])
    assert t.get(f"/export/class/{world.c9a}.xlsx?subject={world.ro}").status_code == 403       # not their subject
    assert t.get(f"/export/class/{world.c9a}.pdf").status_code == 404                              # missing subject
    a = login(app, "adminA")
    wb = load_workbook(io.BytesIO(a.get("/export/school/performance.xlsx").data))
    assert wb.sheetnames == ["Classes", "Attendance"]
    names = [r[0] for r in wb["Classes"].iter_rows(min_row=2, values_only=True)]
    assert names == ["9A", "9B"]                                                                     # school B's class not leaked
    assert q(app, "SELECT COUNT(*) c FROM audit_log WHERE action LIKE 'export_%'")[0]["c"] >= 3


def test_pdf_handles_hungarian_and_romanian_names(app, world):
    import erezulte.db as dbm
    con = dbm.connect(app.config["DATABASE"])
    con.execute("UPDATE users SET first_name='Ștefan', last_name='Őszi-Űr' WHERE id=?", (world.ids["s1"],)); con.commit(); con.close()
    pdf = login(app, "adminA").get(f"/export/student/{world.ids['s1']}.pdf")
    assert pdf.status_code == 200 and b"DejaVu" in pdf.data


def test_translations_complete_and_consistent():
    from erezulte.translations import T
    ph = lambda s: sorted(re.findall(r"\{(\w+)\}", s))
    for k, row in T.items():
        assert set(row) == {"ro", "hu", "en"} and all(row.values()), k
        assert ph(row["ro"]) == ph(row["hu"]) == ph(row["en"]), k


def test_every_ui_key_used_in_templates_exists():
    import glob, os
    from erezulte.translations import T
    root = os.path.join(os.path.dirname(__file__), "..", "erezulte")
    missing = set()
    for f in glob.glob(root + "/**/*.html", recursive=True) + glob.glob(root + "/*.py"):
        for k in re.findall(r"\bt\(\s*'([a-z_0-9]+)'", open(f).read()):
            if not k.endswith("_") and k not in T:
                missing.add(k)
    assert not missing, missing


def test_dates_are_localised(app):
    from erezulte.util import fmt_date
    assert fmt_date("2026-12-04", "ro") == "4 decembrie 2026"
    assert fmt_date("2026-12-04", "hu") == "2026. december 4."
    assert fmt_date("2026-12-04", "en") == "December 4, 2026"
    assert fmt_date("2026-03-09", "ro", short=True) == "9 mar"


def test_all_pages_render_in_all_languages(app, world):
    from erezulte.app import NAV
    import erezulte.db as dbm
    for lang in ("ro", "hu", "en"):
        con = dbm.connect(app.config["DATABASE"]); con.execute("UPDATE users SET lang=?", (lang,)); con.commit(); con.close()
        for who in ("s1", "p1", "t1", "adminA"):
            c = login(app, who)
            role = q(app, "SELECT role FROM users WHERE email=?", f"{who}@a.test")[0]["role"]
            for key, ep, icon in NAV[role]:
                r = c.get(app.url_map.bind("localhost").build(ep))
                assert r.status_code in (200, 302), (who, ep, r.status_code)
                if r.status_code == 200:
                    assert b"UndefinedError" not in r.data


def test_audit_log_page_and_filters(app, world):
    add(login(app, "t1"), world)
    a = login(app, "adminA")
    r = a.get("/admin/audit?action=grade_create")
    assert r.status_code == 200 and b"grade_create" in r.data and b"login" not in r.data.split(b"<tbody>")[1]


def test_healthz_and_pwa_assets(app):
    c = app.test_client()
    assert c.get("/healthz").json == {"status": "ok"}
    m = c.get("/manifest.webmanifest").json
    assert m["name"] == "EREZULTE" and len(m["icons"]) >= 2
    sw = c.get("/sw.js")
    assert sw.status_code == 200 and b"caches" in sw.data and sw.headers["Service-Worker-Allowed"] == "/"
    assert c.get("/static/icons/icon-192.png").status_code == 200
