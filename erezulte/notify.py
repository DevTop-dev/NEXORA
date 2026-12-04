"""Notification center: in-app (DB), email (outbox + optional SMTP) and de-duplication.

Duplicates are impossible by construction: UNIQUE(user_id, dedupe_key).
Browser notifications are shown by the client while the app/PWA is open (see static/app.js).
True background Web Push / mobile push need VAPID keys / FCM-APNs - see README.
"""
import os
import smtplib
from email.message import EmailMessage

from .db import q, ex, get_db

KINDS = ["grade", "absence", "homework", "exam", "schedule", "message", "announcement", "event"]


def prefs(user_id):
    p = {k: {"in_app": 1, "email": 0} for k in KINDS}
    for r in q("SELECT kind,in_app,email FROM notification_prefs WHERE user_id=?", (user_id,)):
        p[r["kind"]] = {"in_app": r["in_app"], "email": r["email"]}
    return p


def notify(user_ids, kind, title, body="", link="", dedupe=None, school_id=None):
    """Create a notification for each user once. Returns number actually created."""
    created = 0
    db = get_db()
    for uid in set(user_ids):
        u = q("SELECT id, school_id, email FROM users WHERE id=? AND active=1", (uid,), one=True)
        if not u or (school_id is not None and u["school_id"] != school_id):
            continue
        pref = prefs(uid).get(kind, {"in_app": 1, "email": 0})
        key = dedupe or f"{kind}:{title}:{link}"
        if pref["in_app"]:
            cur = db.execute("""INSERT OR IGNORE INTO notifications(school_id,user_id,kind,title,body,link,dedupe_key)
                                VALUES(?,?,?,?,?,?,?)""", (u["school_id"], uid, kind, title, body, link, key))
            created += cur.rowcount
        if pref["email"]:
            db.execute("""INSERT OR IGNORE INTO email_outbox(school_id,to_email,subject,body,dedupe_key)
                          VALUES(?,?,?,?,?)""", (u["school_id"], u["email"], f"EREZULTE - {title}", body or title, f"{uid}:{key}"))
    return created


def queue_email(school_id, to_email, subject, body, dedupe=None):
    ex("INSERT OR IGNORE INTO email_outbox(school_id,to_email,subject,body,dedupe_key) VALUES(?,?,?,?,?)",
       (school_id, to_email, subject, body, dedupe))


def flush_outbox(limit=50):
    """Send pending emails through SMTP if configured (EREZULTE_SMTP_HOST). Otherwise leave pending.
    Run from cron: `python manage.py send-emails`."""
    host = os.environ.get("EREZULTE_SMTP_HOST")
    if not host:
        return {"sent": 0, "skipped": "SMTP not configured"}
    sent = 0
    rows = q("SELECT * FROM email_outbox WHERE status='pending' ORDER BY id LIMIT ?", (limit,))
    port = int(os.environ.get("EREZULTE_SMTP_PORT", "587"))
    with smtplib.SMTP(host, port, timeout=20) as s:
        s.starttls()
        if os.environ.get("EREZULTE_SMTP_USER"):
            s.login(os.environ["EREZULTE_SMTP_USER"], os.environ.get("EREZULTE_SMTP_PASS", ""))
        for r in rows:
            m = EmailMessage()
            m["From"] = os.environ.get("EREZULTE_MAIL_FROM", "no-reply@erezulte.local")
            m["To"] = r["to_email"]
            m["Subject"] = r["subject"]
            m.set_content(r["body"])
            try:
                s.send_message(m)
                ex("UPDATE email_outbox SET status='sent', sent_at=datetime('now') WHERE id=?", (r["id"],))
                sent += 1
            except Exception as e:  # keep going; record the failure
                ex("UPDATE email_outbox SET status='failed', error=? WHERE id=?", (str(e)[:200], r["id"]))
    get_db().commit()
    return {"sent": sent}


def parents_of(student_id):
    return [r["parent_id"] for r in q("SELECT parent_id FROM parent_links WHERE parent_id IS NOT NULL AND student_id=?", (student_id,))]
