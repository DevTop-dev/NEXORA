# EREZULTE — Education, Without Limits.

School management platform: gradebook, attendance, timetable, homework, messaging, notifications, analytics, PDF/Excel exports.
Four separate experiences (student, teacher, parent, administrator), multi-school with isolated data, Romanian / Hungarian / English.

## Stack (and where it differs from your brief)
Built and **tested in an environment with no package installs**, so it uses what was available:

| Brief | Built with | Notes |
|---|---|---|
| Next.js + TypeScript | Flask (Python 3.13) + Jinja server-rendered pages | Fast first paint, no client framework |
| Supabase / PostgreSQL | SQLite (WAL, foreign keys, indexes) | Schema is plain SQL (`erezulte/db.py`); porting to PostgreSQL is mostly changing placeholders and `datetime('now')` |
| Tailwind / Framer Motion / Recharts | Hand-written design system (`static/app.css`), CSS animations, own SVG chart library (`static/charts.js`) | Respects `prefers-reduced-motion` |
| PWA | Manifest + service worker + icons | Previously opened pages stay readable offline; cache wiped on logout |

Row-level isolation is enforced in application code (every query filters on `school_id`; central checks in `security.py`), not by database RLS policies. If you move to Supabase/PostgreSQL, re-express those checks as RLS policies as well.

## Run
```
pip install flask openpyxl reportlab        # already present in the build environment
python manage.py init-db
python manage.py seed-demo                  # DEMO data only (fictional, flagged is_demo=1)
EREZULTE_DEMO=1 python manage.py run 5000   # login page then lists demo accounts
python -m pytest tests -q                   # 80 tests
```
Demo accounts (password `Demo-Parola-2026`): `admin@`, `profesor.matematica@`, `elev1@`, `parinte1@` + `demo.erezulte.ro`. `parinte1` has two children (child switcher).
Production: `python manage.py create-school "Name" slug admin@school.ro`, then serve `wsgi:app` with gunicorn/waitress behind HTTPS and set `EREZULTE_HTTPS=1`, `EREZULTE_SECRET`, `EREZULTE_INSTANCE` (data dir with DB + uploads).

## Vercel deployment (demo only)
`app.py` is the Vercel entrypoint, `demo_data/erezulte.db` is a pre-built **fictional** demo database copied to `/tmp` on cold start.
Vercel's filesystem is ephemeral and not shared between serverless instances, so on Vercel: data you change is lost on recycle, and
a login may occasionally not be recognised when a request lands on a different instance. Fine for showing the product; for real
use host it on a VM/container with a persistent disk, or move the data layer to PostgreSQL + object storage.

## What is real
- Auth: hashed passwords (scrypt), lockout after 5 failures, server-side sessions (list/revoke), password reset (single-use, 1 h), optional TOTP 2FA, CSRF on every POST, CSP without inline scripts, security headers.
- RBAC + isolation: students see only themselves, parents only linked children, teachers only classes/subjects they teach (homeroom sees all subjects), admins their school. Files are served only through access-checked routes. All covered by tests (`tests/test_isolation.py`).
- Gradebook: configurable rules per school (scale, pass mark, thesis weight — Romanian (3M+T)/4 by default, rounding, minimum grades, edit window). Decimal arithmetic, half-up rounding. Edits/deletes are audited with before/after.
- Audit log of grade, attendance, user, timetable, settings, export and login events (admin page, per school).
- Notifications: deduplicated by `UNIQUE(user_id, dedupe_key)`, per-kind preferences (in-app / e-mail), browser notifications while the app is open.
- Messaging with minor-safety policy: students cannot start groups or message outside their teachers (school-configurable), parents only teachers of their children, rate limit, read receipts, search.
- GDPR: per-user data export, no data in frontend code, deactivation instead of deletion.

## Needs external services (not faked)
- **E-mail**: messages are queued in `email_outbox`; set `EREZULTE_SMTP_HOST/PORT/USER/PASS`, `EREZULTE_MAIL_FROM` and run `python manage.py send-emails` from cron. Until then password-reset mails are not delivered (set `EREZULTE_DEV=1` to show the link on screen in development only).
- **Background web push / mobile push**: need VAPID keys (`pywebpush`) or FCM/APNs. Currently only foreground browser notifications.
- **Scale**: SQLite suits a single school or a few hundred concurrent users. For hundreds of schools use PostgreSQL + several app workers + object storage for uploads.

## Not done / known limits
- No QR code for 2FA (the secret and otpauth URI are shown).
- Analytics charts use simple means of grades; official figures are in the PDF/Excel reports.
- Timetable editor is form-based (no drag and drop). Parents cannot yet message from a child-specific context beyond the contacts list.
- No load testing was performed.
