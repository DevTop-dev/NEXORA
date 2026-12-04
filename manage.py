#!/usr/bin/env python3
"""EREZULTE management CLI.
  python manage.py init-db
  python manage.py seed-demo            # clearly labelled DEMO data, only into an empty DB
  python manage.py create-school "Name" slug admin@school.ro   # prompts for admin password
  python manage.py send-emails          # flush the e-mail outbox through SMTP (EREZULTE_SMTP_*)
  python manage.py run [port]
"""
import getpass
import os
import sys

from erezulte.app import create_app
from erezulte import db as dbm
from erezulte.seed import seed_demo, make_school, make_user, make_year
from erezulte.security import validate_password


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 1
    app = create_app()
    cmd = argv[1]
    path = app.config["DATABASE"]
    if cmd == "init-db":
        dbm.init_db(path)
        print("database ready:", path)
    elif cmd == "seed-demo":
        print("demo data created" if seed_demo(path) else "database not empty - nothing done")
    elif cmd == "create-school":
        name, slug, email = argv[2], argv[3], argv[4]
        pw = getpass.getpass("Admin password: ")
        err = validate_password(pw)
        if err:
            print("Password rejected:", err)
            return 1
        con = dbm.connect(path)
        sid = make_school(con, name, slug)
        make_year(con, sid, "2026/2027")
        make_user(con, sid, "admin", email, "Admin", name[:30], password=pw, demo=0)
        con.commit()
        print("school created, id", sid)
    elif cmd == "send-emails":
        with app.app_context():
            from erezulte.notify import flush_outbox
            print(flush_outbox())
    elif cmd == "run":
        port = int(argv[2]) if len(argv) > 2 else 5000
        app.run(host="0.0.0.0", port=port, threaded=True)
    else:
        print(__doc__)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
