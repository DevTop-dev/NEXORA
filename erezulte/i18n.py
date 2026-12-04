"""Tiny i18n layer: t(key) with ro/hu/en. Falls back to English, then to the key itself."""
from flask import g

from .translations import T

LANGS = {"ro": "Română", "hu": "Magyar", "en": "English"}


def current_lang():
    u = getattr(g, "user", None)
    if u:
        return u["lang"]
    return getattr(g, "guest_lang", "ro")


def t(key, **kw):
    lang = current_lang()
    row = T.get(key)
    if not row:
        return key
    s = row.get(lang) or row.get("en") or key
    return s.format(**kw) if kw else s
