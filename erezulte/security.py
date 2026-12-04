"""Authentication, sessions, CSRF, TOTP 2FA, RBAC and tenant-scoped access checks."""
import base64
import os
import hashlib
import hmac
import secrets
import struct
import time
from datetime import datetime, timedelta, timezone


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)

from functools import wraps

from flask import abort, g, redirect, request, session, url_for, jsonify, current_app
from werkzeug.security import check_password_hash, generate_password_hash

from .db import q, ex, commit, jdump

SESSION_COOKIE = "erz_sid"
IDLE_HOURS = 8
ABS_DAYS = 14
MAX_FAILS = 5
LOCK_MINUTES = 15
_ip_hits = {}


def now():
    return utcnow().strftime("%Y-%m-%d %H:%M:%S")


def hash_pw(pw):
    # scrypt by default; tests lower the cost through EREZULTE_HASH_METHOD (never set in production)
    return generate_password_hash(pw, method=os.environ.get("EREZULTE_HASH_METHOD", "scrypt"))


def check_pw(h, pw):
    return check_password_hash(h, pw)


def validate_password(pw):
    """Returns an error key or None."""
    if len(pw) < 10:
        return "pw_short"
    if pw.lower() == pw or pw.upper() == pw or not any(c.isdigit() for c in pw):
        return "pw_weak"
    return None


def _th(token):
    return hashlib.sha256(token.encode()).hexdigest()


# ---------------------------------------------------------------- audit
def audit(action, entity, entity_id=None, detail=None, school_id=None, user_id=None):
    u = getattr(g, "user", None)
    ex("INSERT INTO audit_log(school_id,user_id,action,entity,entity_id,detail,ip) VALUES(?,?,?,?,?,?,?)",
       (school_id if school_id is not None else (u["school_id"] if u else None),
        user_id if user_id is not None else (u["id"] if u else None),
        action, entity, entity_id, jdump(detail or {}), request.remote_addr or ""))


# ---------------------------------------------------------------- TOTP
def new_totp_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def _hotp(secret, counter):
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    d = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    o = d[-1] & 15
    return "%06d" % ((struct.unpack(">I", d[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)


def verify_totp(secret, code, window=1):
    code = (code or "").strip().replace(" ", "")
    if not code.isdigit() or len(code) != 6:
        return False
    c = int(time.time() // 30)
    return any(hmac.compare_digest(_hotp(secret, c + i), code) for i in range(-window, window + 1))


def totp_now(secret):  # used by tests
    return _hotp(secret, int(time.time() // 30))


# ---------------------------------------------------------------- sessions
def create_session(user_id, pending_2fa=False):
    token = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(24)
    exp = (utcnow() + timedelta(days=ABS_DAYS)).strftime("%Y-%m-%d %H:%M:%S")
    ex("INSERT INTO sessions(user_id,token_hash,csrf,user_agent,ip,expires_at,pending_2fa) VALUES(?,?,?,?,?,?,?)",
       (user_id, _th(token), csrf, (request.user_agent.string or "")[:200], request.remote_addr or "", exp,
        1 if pending_2fa else 0))
    commit()
    return token


def load_user():
    g.user = None
    g.sess = None
    tok = request.cookies.get(SESSION_COOKIE)
    if not tok:
        return
    s = q("SELECT * FROM sessions WHERE token_hash=?", (_th(tok),), one=True)
    if not s:
        return
    n = utcnow()
    if s["expires_at"] < now() or datetime.strptime(s["last_seen"], "%Y-%m-%d %H:%M:%S") < n - timedelta(hours=IDLE_HOURS):
        ex("DELETE FROM sessions WHERE id=?", (s["id"],))
        commit()
        return
    u = q("SELECT * FROM users WHERE id=? AND active=1", (s["user_id"],), one=True)
    if not u:
        return
    if (n - datetime.strptime(s["last_seen"], "%Y-%m-%d %H:%M:%S")).total_seconds() > 300:
        ex("UPDATE sessions SET last_seen=? WHERE id=?", (now(), s["id"]))
        commit()
    g.sess = s
    if not s["pending_2fa"]:
        g.user = u


def pending_user():
    return q("SELECT * FROM users WHERE id=?", (g.sess["user_id"],), one=True) if g.sess and g.sess["pending_2fa"] else None


def revoke_sessions(user_id, except_id=None):
    ex("DELETE FROM sessions WHERE user_id=? AND id IS NOT ?", (user_id, except_id))


def attempt_login(email, password):
    """Returns (user_row|None, error_key|None). Applies lockout and IP throttling."""
    ip = request.remote_addr or ""
    hits = [t for t in _ip_hits.get(ip, []) if t > time.time() - 300]
    if len(hits) >= 30 and not current_app.config.get("TESTING"):
        return None, "too_many"
    _ip_hits[ip] = hits + [time.time()]
    u = q("SELECT * FROM users WHERE lower(email)=lower(?)", (email.strip(),), one=True)
    if not u:
        check_password_hash(generate_password_hash("x"), password)  # equalise timing
        return None, "bad_login"
    if u["locked_until"] and u["locked_until"] > now():
        return None, "locked"
    if not u["active"] or not check_pw(u["password_hash"], password):
        fails = u["failed_logins"] + 1
        lock = (utcnow() + timedelta(minutes=LOCK_MINUTES)).strftime("%Y-%m-%d %H:%M:%S") if fails >= MAX_FAILS else None
        ex("UPDATE users SET failed_logins=?, locked_until=? WHERE id=?", (0 if lock else fails, lock, u["id"]))
        audit("login_failed", "user", u["id"], {"locked": bool(lock)}, school_id=u["school_id"], user_id=u["id"])
        commit()
        return None, "bad_login"
    ex("UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=?", (u["id"],))
    return u, None


# ---------------------------------------------------------------- CSRF
def preauth_csrf():
    if "pc" not in session:
        session["pc"] = secrets.token_urlsafe(24)
    return session["pc"]


def csrf_token():
    return g.sess["csrf"] if g.get("sess") else preauth_csrf()


def check_csrf():
    sent = request.form.get("_csrf") or request.headers.get("X-CSRF-Token") or ""
    expect = g.sess["csrf"] if g.get("sess") else session.get("pc", "")
    if not expect or not hmac.compare_digest(sent, expect):
        abort(400, "csrf")


# ---------------------------------------------------------------- RBAC
def login_required(f):
    @wraps(f)
    def w(*a, **k):
        if not g.user:
            if request.path.startswith("/api/"):
                return jsonify(error="auth"), 401
            return redirect(url_for("auth.login", next=request.path))
        return f(*a, **k)
    return w


def role_required(*roles):
    def deco(f):
        @wraps(f)
        @login_required
        def w(*a, **k):
            if g.user["role"] not in roles:
                abort(403)
            return f(*a, **k)
        return w
    return deco


def scope_classes_for_teacher(uid):
    return {r["class_id"] for r in q("SELECT DISTINCT class_id FROM teaching WHERE teacher_id=?", (uid,))}


def homeroom_classes(uid):
    return {r["id"] for r in q("SELECT id FROM classes WHERE homeroom_teacher_id=?", (uid,))}


def teaches(user, class_id, subject_id):
    return q("SELECT 1 FROM teaching WHERE school_id=? AND class_id=? AND subject_id=? AND teacher_id=?",
             (user["school_id"], class_id, subject_id, user["id"]), one=True) is not None


def class_in_school(class_id, school_id):
    return q("SELECT * FROM classes WHERE id=? AND school_id=?", (class_id, school_id), one=True)


def student_classes(student_id):
    return [r["class_id"] for r in q("SELECT class_id FROM enrollments WHERE student_id=?", (student_id,))]


def can_view_student(user, student_id):
    """Central rule for who may read a student's private data."""
    s = q("SELECT id, school_id FROM users WHERE id=? AND role='student'", (student_id,), one=True)
    if not s or s["school_id"] != user["school_id"]:
        return False
    r = user["role"]
    if r == "admin":
        return True
    if r == "student":
        return user["id"] == student_id
    if r == "parent":
        return q("SELECT 1 FROM parent_links WHERE parent_id=? AND student_id=?", (user["id"], student_id), one=True) is not None
    if r == "teacher":
        return q("""SELECT 1 FROM enrollments e JOIN teaching t ON t.class_id=e.class_id
                    WHERE e.student_id=? AND t.teacher_id=? UNION
                    SELECT 1 FROM enrollments e JOIN classes c ON c.id=e.class_id
                    WHERE e.student_id=? AND c.homeroom_teacher_id=?""",
                 (student_id, user["id"], student_id, user["id"]), one=True) is not None
    return False


def children_of(parent_id):
    return q("""SELECT u.* FROM parent_links p JOIN users u ON u.id=p.student_id
                WHERE p.parent_id=? AND u.active=1 ORDER BY u.first_name""", (parent_id,))


def viewed_student_id():
    """Student whose data the current page shows: self (student) or selected child (parent)."""
    u = g.user
    if u["role"] == "student":
        return u["id"]
    if u["role"] == "parent":
        kids = [c["id"] for c in children_of(u["id"])]
        if not kids:
            return None
        ac = g.sess["active_child"]
        return ac if ac in kids else kids[0]
    return None
