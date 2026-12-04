"""Vercel entrypoint (exports `app`). Locally use `python manage.py run`.

Vercel's filesystem is read-only except /tmp and every serverless instance has its own copy, so this deployment is a
DEMO: a pre-built, clearly labelled demo database is copied to /tmp on cold start; changes are not shared between
instances and are lost when an instance is recycled. Production needs PostgreSQL + object storage (see README)."""
import hashlib
import os
import shutil

if os.environ.get("VERCEL"):
    inst = "/tmp/erezulte"
    os.makedirs(inst, exist_ok=True)
    os.environ.setdefault("EREZULTE_INSTANCE", inst)
    os.environ.setdefault("EREZULTE_HTTPS", "1")
    os.environ.setdefault("EREZULTE_DEMO", "1")
    os.environ.setdefault("EREZULTE_SECRET", hashlib.sha256(("erezulte-demo-" + os.environ.get("VERCEL_PROJECT_ID", "x")).encode()).hexdigest())
    target = os.path.join(inst, "erezulte.db")
    if not os.path.exists(target):
        shutil.copyfile(os.path.join(os.path.dirname(os.path.abspath(__file__)), "demo_data", "erezulte.db"), target)

from erezulte.app import create_app  # noqa: E402

app = create_app()
