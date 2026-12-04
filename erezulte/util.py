"""Dates, localisation helpers, protected file storage."""
import os
import re
import secrets
from datetime import date, datetime, timedelta

from flask import current_app, g

from .db import q, ex
from .security import children_of

MONTHS = {
    "ro": ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"],
    "hu": ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"],
    "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
}
DAYS = {
    "ro": ["Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă", "Duminică"],
    "hu": ["Hétfő", "Kedd", "Szerda", "Csütörtök", "Péntek", "Szombat", "Vasárnap"],
    "en": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
}
ALLOWED_EXT = {"pdf", "png", "jpg", "jpeg", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "odt", "zip", "csv"}
MAX_UPLOAD = 10 * 1024 * 1024


def today():
    t = os.environ.get("EREZULTE_TODAY")
    return date.fromisoformat(t) if t else date.today()


def iso(d):
    return d.isoformat() if isinstance(d, (date, datetime)) else d


def parse_date(s, default=None):
    try:
        return date.fromisoformat(s)
    except (TypeError, ValueError):
        return default


def monday(d):
    return d - timedelta(days=d.weekday())


def fmt_date(s, lang, short=False):
    d = parse_date(s[:10]) if isinstance(s, str) else s
    if not d:
        return ""
    m = MONTHS[lang][d.month - 1]
    if lang == "hu":
        return f"{d.year}. {m[:3] if short else m} {d.day}."
    if lang == "en":
        return f"{m[:3] if short else m} {d.day}, {d.year}" if not short else f"{m[:3]} {d.day}"
    return f"{d.day} {m[:3] if short else m} {d.year}" if not short else f"{d.day} {m[:3]}"


def weekday_name(i, lang, short=False):
    n = DAYS[lang][i % 7]
    return n[:3] if short else n


def semester_for(date_str, year):
    return 2 if year and date_str >= year["sem2_start"] else 1


def active_year(school_id):
    return q("SELECT * FROM academic_years WHERE school_id=? AND active=1", (school_id,), one=True)


def student_class(student_id, school_id):
    """Current class of a student in the active academic year."""
    return q("""SELECT c.* FROM enrollments e JOIN classes c ON c.id=e.class_id
                JOIN academic_years y ON y.id=c.year_id AND y.active=1
                WHERE e.student_id=? AND c.school_id=?""", (student_id, school_id), one=True)


def initials(u):
    return (u["first_name"][:1] + u["last_name"][:1]).upper()


def full_name(u):
    return f"{u['first_name']} {u['last_name']}"


# ------------------------------------------------------------------ files
def save_upload(fs, owner):
    """Validate and store an uploaded werkzeug FileStorage. Returns file id or None. Raises ValueError."""
    if not fs or not fs.filename:
        return None
    name = os.path.basename(fs.filename)
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED_EXT:
        raise ValueError("file_type")
    data = fs.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise ValueError("file_big")
    stored = secrets.token_hex(16) + "." + ext
    folder = os.path.join(current_app.config["UPLOAD_DIR"], str(owner["school_id"]))
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, stored), "wb") as f:
        f.write(data)
    safe = re.sub(r"[^\w.\- ]", "_", name)[:120]
    return ex("INSERT INTO files(school_id,owner_id,name,stored_name,size,mime) VALUES(?,?,?,?,?,?)",
              (owner["school_id"], owner["id"], safe, stored, len(data), fs.mimetype or "application/octet-stream"))


def can_access_file(user, f):
    """Files are never public: access is derived from the object that references the file."""
    if not f or f["school_id"] != user["school_id"]:
        return False
    uid, role, fid = user["id"], user["role"], f["id"]
    if role == "admin" or f["owner_id"] == uid:
        return True
    if role == "student":
        sids = [uid]
    elif role == "parent":
        sids = [c["id"] for c in children_of(uid)]
    else:
        sids = []
    ph = ",".join("?" * len(sids)) or "NULL"
    classes = [r["class_id"] for r in q(f"SELECT class_id FROM enrollments WHERE student_id IN ({ph})", sids)] if sids else []
    cph = ",".join("?" * len(classes)) or "NULL"
    if classes:
        if q(f"SELECT 1 FROM homework WHERE file_id=? AND class_id IN ({cph})", [fid] + classes, one=True):
            return True
        if q(f"SELECT 1 FROM materials WHERE file_id=? AND class_id IN ({cph})", [fid] + classes, one=True):
            return True
    if sids and q(f"SELECT 1 FROM submissions WHERE file_id=? AND student_id IN ({ph})", [fid] + sids, one=True):
        return True
    if role == "teacher":
        if q("""SELECT 1 FROM submissions s JOIN homework h ON h.id=s.homework_id
                WHERE s.file_id=? AND h.teacher_id=?""", (fid, uid), one=True):
            return True
        if q("""SELECT 1 FROM homework h JOIN teaching t ON t.class_id=h.class_id AND t.teacher_id=?
                WHERE h.file_id=?""", (uid, fid), one=True):
            return True
    if q("""SELECT 1 FROM messages m JOIN thread_members tm ON tm.thread_id=m.thread_id
            WHERE m.file_id=? AND tm.user_id=?""", (fid, uid), one=True):
        return True
    d = q("SELECT * FROM documents WHERE file_id=?", (fid,), one=True)
    if d:
        if d["student_id"]:
            return d["student_id"] in sids
        return d["audience"] in ("all", role + "s")
    return False
