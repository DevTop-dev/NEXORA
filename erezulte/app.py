import os
import secrets

from flask import Flask, g, request, render_template, jsonify, session

from . import db as dbm
from .security import load_user, csrf_token, check_csrf, children_of, viewed_student_id
from .i18n import t, current_lang, LANGS
from .util import fmt_date, weekday_name, initials, full_name, today, MONTHS
from .grades import school_rules
from .notify import KINDS

NAV = {
    "student": [("dashboard", "core.dashboard", "home"), ("timetable", "core.timetable", "clock"),
                ("grades", "student.grades", "star"), ("homework", "student.homework", "book"),
                ("attendance", "student.attendance", "check"), ("exams", "student.exams", "target"),
                ("materials", "student.materials", "folder"), ("messages", "core.messages", "chat"),
                ("calendar", "core.calendar", "calendar"), ("statistics", "student.stats", "chart"),
                ("achievements", "student.achievements", "trophy")],
    "parent": [("dashboard", "core.dashboard", "home"), ("grades", "student.grades", "star"),
               ("attendance", "student.attendance", "check"), ("homework", "student.homework", "book"),
               ("timetable", "core.timetable", "clock"), ("exams", "student.exams", "target"),
               ("summary", "student.summary", "chart"), ("messages", "core.messages", "chat"),
               ("announcements", "core.announcements", "megaphone"), ("documents", "student.documents", "file"),
               ("calendar", "core.calendar", "calendar")],
    "teacher": [("dashboard", "core.dashboard", "home"), ("my_classes", "teacher.classes", "users"),
                ("timetable", "core.timetable", "clock"), ("attendance", "teacher.attendance", "check"),
                ("homework", "teacher.homework", "book"), ("exams", "teacher.exams", "target"),
                ("materials", "teacher.materials", "folder"), ("messages", "core.messages", "chat"),
                ("announcements", "core.announcements", "megaphone"), ("calendar", "core.calendar", "calendar")],
    "admin": [("dashboard", "core.dashboard", "home"), ("users", "admin.users", "users"),
              ("classes", "admin.classes", "layers"), ("subjects", "admin.subjects", "book"),
              ("timetable", "admin.timetable", "clock"), ("years", "admin.years", "calendar"),
              ("announcements", "admin.announcements", "megaphone"), ("documents", "admin.documents", "file"),
              ("analytics", "admin.analytics", "chart"), ("messages", "core.messages", "chat"),
              ("audit_log", "admin.audit_view", "shield"), ("settings_school", "admin.school_settings", "settings")],
}
PRIMARY = {"student": 4, "parent": 4, "teacher": 4, "admin": 4}


def create_app(config=None):
    root = os.path.dirname(os.path.abspath(__file__))
    inst = os.environ.get("EREZULTE_INSTANCE", os.path.join(os.path.dirname(root), "instance"))
    os.makedirs(inst, exist_ok=True)
    app = Flask(__name__, static_folder=os.path.join(root, "static"), template_folder=os.path.join(root, "templates"))
    keyfile = os.path.join(inst, "secret.key")
    if not os.path.exists(keyfile):
        with open(keyfile, "w") as f:
            f.write(secrets.token_hex(32))
        os.chmod(keyfile, 0o600)
    app.config.update(
        SECRET_KEY=os.environ.get("EREZULTE_SECRET") or open(keyfile).read(),
        DATABASE=os.path.join(inst, "erezulte.db"),
        UPLOAD_DIR=os.path.join(inst, "uploads"),
        MAX_CONTENT_LENGTH=12 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("EREZULTE_HTTPS") == "1",
        DEV_MODE=os.environ.get("EREZULTE_DEV") == "1",
        SEND_FILE_MAX_AGE_DEFAULT=86400,
    )
    if config:
        app.config.update(config)
    dbm.init_db(app.config["DATABASE"])
    app.teardown_appcontext(dbm.close_db)

    from .views_auth import bp as auth_bp
    from .views_core import bp as core_bp
    from .views_student import bp as student_bp
    from .views_teacher import bp as teacher_bp
    from .views_admin import bp as admin_bp
    from .views_export import bp as export_bp
    for b in (auth_bp, core_bp, student_bp, teacher_bp, admin_bp, export_bp):
        app.register_blueprint(b)

    app.jinja_env.globals.update(t=t, csrf=csrf_token)
    from datetime import timedelta as _td
    app.jinja_env.filters["timedelta"] = lambda n: _td(days=n)

    @app.before_request
    def _before():
        load_user()
        g.guest_lang = request.accept_languages.best_match(["ro", "hu", "en"]) or "ro"
        if request.method in ("POST", "PUT", "DELETE", "PATCH"):
            check_csrf()

    @app.after_request
    def _after(resp):
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["Referrer-Policy"] = "same-origin"
        resp.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        resp.headers["Content-Security-Policy"] = ("default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                                                   "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'")
        if request.endpoint != "static" and resp.mimetype in ("text/html", "application/json"):
            resp.headers["Cache-Control"] = "no-store" if resp.mimetype == "application/json" else "private, no-cache"
        return resp

    @app.context_processor
    def _ctx():
        u = g.get("user")
        d = dict(t=t, lang=current_lang(), langs=LANGS, csrf=csrf_token, fmt_date=lambda s, short=False: fmt_date(s, current_lang(), short),
                 wday=lambda i, short=False: weekday_name(i, current_lang(), short), initials=initials, full_name=full_name,
                 today=today(), cur=u, nav=[], more_nav=[], unread=0, children=[], viewed=None, notif_kinds=KINDS,
                 months=MONTHS[current_lang()], dev_mode=app.config["DEV_MODE"], demo=os.environ.get("EREZULTE_DEMO") == "1")
        if u:
            items = NAV[u["role"]]
            n = PRIMARY[u["role"]]
            d["nav"], d["more_nav"] = items[:n], items[n:]
            d["unread"] = dbm.q("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read_at IS NULL", (u["id"],), one=True)["c"]
            d["school"] = dbm.q("SELECT * FROM schools WHERE id=?", (u["school_id"],), one=True)
            if u["role"] == "parent":
                d["children"] = children_of(u["id"])
                vid = viewed_student_id()
                d["viewed"] = next((c for c in d["children"] if c["id"] == vid), None)
            elif u["role"] == "student":
                d["viewed"] = u
        return d

    def _err(code, key):
        if request.path.startswith("/api/"):
            return jsonify(error=key), code
        return render_template("error.html", code=code, key=key), code

    @app.errorhandler(400)
    def e400(e):
        return _err(400, "err_400")

    @app.errorhandler(403)
    def e403(e):
        return _err(403, "err_403")

    @app.errorhandler(404)
    def e404(e):
        return _err(404, "err_404")

    @app.errorhandler(413)
    def e413(e):
        return _err(413, "file_big")

    @app.errorhandler(500)
    def e500(e):
        return _err(500, "err_500")

    @app.route("/healthz")
    def healthz():
        dbm.q("SELECT 1")
        return {"status": "ok"}

    @app.route("/sw.js")
    def sw():
        r = app.send_static_file("sw.js")
        r.headers["Service-Worker-Allowed"] = "/"
        r.headers["Cache-Control"] = "no-cache"
        return r

    @app.route("/manifest.webmanifest")
    def manifest():
        return app.send_static_file("manifest.webmanifest")

    return app
