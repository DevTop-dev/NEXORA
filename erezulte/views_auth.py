import secrets
from datetime import timedelta

from flask import Blueprint, render_template, request, redirect, url_for, g, flash, make_response, abort, session, current_app

from .db import q, ex, commit
from .security import (attempt_login, create_session, SESSION_COOKIE, audit, hash_pw, check_pw, validate_password, _th,
                       verify_totp, new_totp_secret, utcnow, revoke_sessions, login_required, now, pending_user, ABS_DAYS)
from .notify import queue_email, prefs, KINDS
from .i18n import t, LANGS

bp = Blueprint("auth", __name__)


def _set_cookie(resp, token):
    resp.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="Lax", max_age=ABS_DAYS * 86400,
                    secure=current_app.config.get("SESSION_COOKIE_SECURE", False))
    return resp


def _safe_next(n):
    return n if n and n.startswith("/") and not n.startswith("//") else url_for("core.dashboard")


@bp.route("/login", methods=["GET", "POST"])
def login():
    if g.user:
        return redirect(url_for("core.dashboard"))
    err = None
    if request.method == "POST":
        u, err = attempt_login(request.form.get("email", ""), request.form.get("password", ""))
        if u:
            tok = create_session(u["id"], pending_2fa=bool(u["totp_enabled"]))
            audit("login", "user", u["id"], {"2fa_pending": bool(u["totp_enabled"])}, school_id=u["school_id"], user_id=u["id"])
            commit()
            nxt = url_for("auth.login_2fa") if u["totp_enabled"] else _safe_next(request.args.get("next"))
            return _set_cookie(make_response(redirect(nxt)), tok)
        commit()
    return render_template("auth/login.html", err=err), (401 if err else 200)


@bp.route("/login/2fa", methods=["GET", "POST"])
def login_2fa():
    u = pending_user()
    if not u:
        return redirect(url_for("auth.login"))
    err = None
    if request.method == "POST":
        if verify_totp(u["totp_secret"], request.form.get("code")):
            ex("UPDATE sessions SET pending_2fa=0 WHERE id=?", (g.sess["id"],))
            audit("login_2fa", "user", u["id"], {}, school_id=u["school_id"], user_id=u["id"])
            commit()
            return redirect(url_for("core.dashboard"))
        err = "bad_code"
        audit("login_2fa_failed", "user", u["id"], {}, school_id=u["school_id"], user_id=u["id"])
        commit()
    return render_template("auth/twofa.html", err=err), (401 if err else 200)


@bp.route("/logout", methods=["POST"])
def logout():
    if g.get("sess"):
        ex("DELETE FROM sessions WHERE id=?", (g.sess["id"],))
        if g.user:
            audit("logout", "user", g.user["id"])
        commit()
    resp = make_response(redirect(url_for("auth.login")))
    resp.delete_cookie(SESSION_COOKIE)
    resp.headers["Clear-Site-Data"] = '"cache"'
    return resp


@bp.route("/forgot", methods=["GET", "POST"])
def forgot():
    sent = False
    link = None
    if request.method == "POST":
        u = q("SELECT * FROM users WHERE lower(email)=lower(?) AND active=1", (request.form.get("email", "").strip(),), one=True)
        if u:
            tok = secrets.token_urlsafe(32)
            ex("INSERT INTO password_resets(user_id,token_hash,expires_at) VALUES(?,?,?)",
               (u["id"], _th(tok), (utcnow() + timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S")))
            link = request.host_url.rstrip("/") + url_for("auth.reset", token=tok)
            queue_email(u["school_id"], u["email"], "EREZULTE - " + t("reset_password"), link)
            audit("password_reset_requested", "user", u["id"], {}, school_id=u["school_id"], user_id=u["id"])
            commit()
        sent = True  # same response whether or not the account exists
    return render_template("auth/forgot.html", sent=sent, link=link if current_app.config["DEV_MODE"] else None)


@bp.route("/reset/<token>", methods=["GET", "POST"])
def reset(token):
    r = q("SELECT * FROM password_resets WHERE token_hash=? AND used=0 AND expires_at>?", (_th(token), now()), one=True)
    if not r:
        abort(404)
    err = None
    if request.method == "POST":
        pw = request.form.get("password", "")
        err = validate_password(pw)
        if not err and pw != request.form.get("password2"):
            err = "pw_mismatch"
        if not err:
            ex("UPDATE users SET password_hash=?, failed_logins=0, locked_until=NULL WHERE id=?", (hash_pw(pw), r["user_id"]))
            ex("UPDATE password_resets SET used=1 WHERE id=?", (r["id"],))
            revoke_sessions(r["user_id"])
            u = q("SELECT school_id FROM users WHERE id=?", (r["user_id"],), one=True)
            audit("password_reset", "user", r["user_id"], {}, school_id=u["school_id"], user_id=r["user_id"])
            commit()
            return redirect(url_for("auth.login"))
    return render_template("auth/reset.html", err=err)


@bp.route("/settings", methods=["GET", "POST"])
@login_required
def settings():
    u = g.user
    msg = err = None
    if request.method == "POST":
        act = request.form.get("action")
        if act == "profile":
            lang = request.form.get("lang")
            theme = request.form.get("theme")
            if lang in LANGS and theme in ("light", "dark", "system"):
                ex("UPDATE users SET lang=?, theme=? WHERE id=?", (lang, theme, u["id"]))
                audit("settings_update", "user", u["id"], {"lang": lang, "theme": theme})
                commit()
                return redirect(url_for("auth.settings", saved=1))
        elif act == "password":
            if not check_pw(u["password_hash"], request.form.get("current", "")):
                err = "bad_login"
            else:
                pw = request.form.get("password", "")
                err = validate_password(pw) or (None if pw == request.form.get("password2") else "pw_mismatch")
                if not err:
                    ex("UPDATE users SET password_hash=? WHERE id=?", (hash_pw(pw), u["id"]))
                    revoke_sessions(u["id"], except_id=g.sess["id"])
                    audit("password_change", "user", u["id"])
                    commit()
                    return redirect(url_for("auth.settings", saved=1))
        elif act == "notif":
            for k in KINDS:
                ex("""INSERT INTO notification_prefs(user_id,kind,in_app,email) VALUES(?,?,?,?)
                      ON CONFLICT(user_id,kind) DO UPDATE SET in_app=excluded.in_app, email=excluded.email""",
                   (u["id"], k, 1 if request.form.get("in_" + k) else 0, 1 if request.form.get("em_" + k) else 0))
            commit()
            return redirect(url_for("auth.settings", saved=1))
        elif act == "2fa_start":
            ex("UPDATE users SET totp_secret=?, totp_enabled=0 WHERE id=?", (new_totp_secret(), u["id"]))
            commit()
            return redirect(url_for("auth.settings"))
        elif act == "2fa_confirm":
            fresh = q("SELECT * FROM users WHERE id=?", (u["id"],), one=True)
            if fresh["totp_secret"] and verify_totp(fresh["totp_secret"], request.form.get("code")):
                ex("UPDATE users SET totp_enabled=1 WHERE id=?", (u["id"],))
                audit("2fa_enabled", "user", u["id"])
                commit()
                return redirect(url_for("auth.settings", saved=1))
            err = "bad_code"
        elif act == "2fa_disable":
            if check_pw(u["password_hash"], request.form.get("current", "")):
                ex("UPDATE users SET totp_enabled=0, totp_secret=NULL WHERE id=?", (u["id"],))
                audit("2fa_disabled", "user", u["id"])
                commit()
                return redirect(url_for("auth.settings", saved=1))
            err = "bad_login"
        elif act == "revoke":
            ex("DELETE FROM sessions WHERE id=? AND user_id=?", (request.form.get("sid", type=int), u["id"]))
            commit()
            return redirect(url_for("auth.settings"))
    fresh = q("SELECT * FROM users WHERE id=?", (u["id"],), one=True)
    sessions = q("SELECT * FROM sessions WHERE user_id=? AND pending_2fa=0 ORDER BY last_seen DESC", (u["id"],))
    uri = None
    if fresh["totp_secret"] and not fresh["totp_enabled"]:
        uri = f"otpauth://totp/EREZULTE:{fresh['email']}?secret={fresh['totp_secret']}&issuer=EREZULTE"
    return render_template("auth/settings.html", me=fresh, sessions=sessions, prefs=prefs(u["id"]), err=err, uri=uri,
                           saved=request.args.get("saved"))


@bp.route("/settings/export")
@login_required
def export_my_data():
    """GDPR: data portability for the signed-in user (own profile, own audit trail, own notifications)."""
    u = q("SELECT id,school_id,role,email,first_name,last_name,lang,theme,created_at FROM users WHERE id=?", (g.user["id"],), one=True)
    data = {"profile": dict(u),
            "notifications": [dict(r) for r in q("SELECT kind,title,body,created_at,read_at FROM notifications WHERE user_id=?", (u["id"],))],
            "activity": [dict(r) for r in q("SELECT action,entity,created_at FROM audit_log WHERE user_id=? ORDER BY id DESC LIMIT 500", (u["id"],))]}
    if u["role"] == "student":
        data["grades"] = [dict(r) for r in q("SELECT subject_id,kind,value,weight,date,comment FROM grades WHERE student_id=? AND deleted=0", (u["id"],))]
        data["attendance"] = [dict(r) for r in q("SELECT date,period,status,note FROM attendance WHERE student_id=?", (u["id"],))]
    audit("data_export", "user", u["id"])
    commit()
    import json
    resp = make_response(json.dumps(data, ensure_ascii=False, indent=2))
    resp.headers["Content-Type"] = "application/json; charset=utf-8"
    resp.headers["Content-Disposition"] = "attachment; filename=my-erezulte-data.json"
    return resp
