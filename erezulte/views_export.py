"""PDF (reportlab) and Excel (openpyxl) exports. Same access rules as the screens they mirror."""
import io
import os

from flask import Blueprint, g, abort, request, send_file, current_app
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

from .db import q
from .security import role_required, can_view_student, audit, login_required
from .grades import school_rules, semester_average, annual_average
from .services import student_grade_data, attendance_summary
from .i18n import t, current_lang
from .util import today, fmt_date, semester_for, active_year
from .db import commit

bp = Blueprint("export", __name__, url_prefix="/export")
_fonts = {}


def _font():
    if not _fonts:
        d = os.path.join(current_app.static_folder, "fonts")
        pdfmetrics.registerFont(TTFont("DV", os.path.join(d, "DejaVuSans.ttf")))
        pdfmetrics.registerFont(TTFont("DV-B", os.path.join(d, "DejaVuSans-Bold.ttf")))
        _fonts["ok"] = 1
    return "DV", "DV-B"


def _pdf(story_fn, title):
    f, fb = _font()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=20 * mm, bottomMargin=18 * mm, title=title, author="EREZULTE")
    st = {"h1": ParagraphStyle("h1", fontName=fb, fontSize=18, leading=22, textColor=colors.HexColor("#111111")),
          "h2": ParagraphStyle("h2", fontName=fb, fontSize=11, leading=14, spaceBefore=10, spaceAfter=4, textColor=colors.HexColor("#111111")),
          "p": ParagraphStyle("p", fontName=f, fontSize=9, leading=12, textColor=colors.HexColor("#333333")),
          "muted": ParagraphStyle("m", fontName=f, fontSize=8, leading=10, textColor=colors.HexColor("#777777"))}
    story = story_fn(st, f, fb)

    def footer(c, d):
        c.saveState()
        c.setFont(f, 7)
        c.setFillColor(colors.HexColor("#888888"))
        c.drawString(18 * mm, 10 * mm, f"EREZULTE · {t('generated')} {fmt_date(today(), current_lang())}")
        c.drawRightString(A4[0] - 18 * mm, 10 * mm, str(d.page))
        c.restoreState()
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    buf.seek(0)
    return buf


def _table(data, f, fb, widths=None, align_right_from=1):
    tb = Table(data, colWidths=widths, repeatRows=1)
    tb.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, 0), fb), ("FONTNAME", (0, 1), (-1, -1), f), ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111111")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f4f4f5")]),
        ("ALIGN", (align_right_from, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LINEBELOW", (0, -1), (-1, -1), 0.5, colors.HexColor("#cccccc")), ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
    return tb


def _fmt(a, key="final"):
    return "" if not a else (f"{a[key]:g}")


def _student_rows(school, sid):
    rules, rows, subs, ov, cls = student_grade_data(school, sid)
    out = []
    for k, s in subs.items():
        o = ov[k]
        out.append((s["name"], o["s1"], o["s2"], o["annual"], len([g for sem in (1, 2) for g in o["grades"][sem]])))
    return rules, out, cls


@bp.route("/student/<int:sid>.pdf")
@login_required
def student_pdf(sid):
    if not can_view_student(g.user, sid):
        abort(403)
    school = q("SELECT * FROM schools WHERE id=?", (g.user["school_id"],), one=True)
    st = q("SELECT * FROM users WHERE id=?", (sid,), one=True)
    rules, rows, cls = _student_rows(school, sid)
    att = attendance_summary(school["id"], sid)
    year = active_year(school["id"])

    def story(S, f, fb):
        s = [Paragraph("EREZULTE", S["muted"]), Paragraph(t("report_card"), S["h1"]), Spacer(1, 4),
             Paragraph(f"<b>{st['first_name']} {st['last_name']}</b> · {cls['name'] if cls else ''} · {year['name'] if year else ''}", S["p"]),
             Paragraph(school["name"], S["muted"]), Spacer(1, 10)]
        data = [[t("subject"), t("semester") + " I", t("semester") + " II", t("annual_avg")]]
        for name, s1, s2, an, n in rows:
            data.append([name, _fmt(s1), _fmt(s2), f"{an:g}" if an is not None else ""])
        s.append(_table(data, f, fb, [80 * mm, 30 * mm, 30 * mm, 30 * mm]))
        s.append(Paragraph(t("attendance"), S["h2"]))
        s.append(_table([[t("absences_total"), t("excused"), t("unexcused"), t("late")],
                         [att["total"], att["excused"], att["unexcused"], att["late"]]], f, fb, align_right_from=0))
        s.append(Spacer(1, 8))
        s.append(Paragraph(t("rules_note", mark=rules["pass_mark"], w=int(rules["thesis_weight"] * 100)), S["muted"]))
        return s
    audit("export_student_pdf", "user", sid)
    commit()
    return send_file(_pdf(story, "Report card"), mimetype="application/pdf", download_name=f"report-{sid}.pdf")


@bp.route("/student/<int:sid>.xlsx")
@login_required
def student_xlsx(sid):
    if not can_view_student(g.user, sid):
        abort(403)
    school = q("SELECT * FROM schools WHERE id=?", (g.user["school_id"],), one=True)
    rules, rows, cls = _student_rows(school, sid)
    wb = Workbook()
    ws = wb.active
    ws.title = "Grades"
    _sheet(ws, [t("subject"), t("semester") + " I", t("semester") + " II", t("annual_avg"), t("grades")],
           [[n, s1["final"] if s1 else None, s2["final"] if s2 else None, an, c] for n, s1, s2, an, c in rows])
    audit("export_student_xlsx", "user", sid)
    commit()
    return _xlsx(wb, f"student-{sid}.xlsx")


def _sheet(ws, header, rows):
    ws.append(header)
    for r in rows:
        ws.append(r)
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="111111")
        c.alignment = Alignment(horizontal="center", vertical="center")
    for i, col in enumerate(ws.columns, 1):
        ws.column_dimensions[get_column_letter(i)].width = min(max(len(str(c.value or "")) for c in col) + 3, 40)
    ws.freeze_panes = "B2"


def _xlsx(wb, name):
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return send_file(buf, mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", download_name=name)


def _class_table(cid, subject_id):
    school = q("SELECT * FROM schools WHERE id=?", (g.user["school_id"],), one=True)
    c = q("SELECT * FROM classes WHERE id=? AND school_id=?", (cid, school["id"]), one=True)
    sub = q("SELECT * FROM subjects WHERE id=? AND school_id=?", (subject_id, school["id"]), one=True)
    if not c or not sub:
        abort(404)
    ok = q("SELECT 1 FROM teaching WHERE class_id=? AND subject_id=? AND (teacher_id=? OR ?)", (cid, subject_id, g.user["id"], g.user["role"] == "admin"), one=True)
    if not ok:
        abort(403)
    rules = school_rules(school)
    students = q("SELECT u.* FROM enrollments e JOIN users u ON u.id=e.student_id WHERE e.class_id=? ORDER BY u.last_name,u.first_name", (cid,))
    grades = q("SELECT * FROM grades WHERE class_id=? AND subject_id=? AND deleted=0 ORDER BY date,id", (cid, subject_id))
    rows = []
    for s in students:
        g1 = [x for x in grades if x["student_id"] == s["id"] and x["semester"] == 1]
        g2 = [x for x in grades if x["student_id"] == s["id"] and x["semester"] == 2]
        a1, a2 = semester_average(g1, rules, bool(sub["has_thesis"])), semester_average(g2, rules, bool(sub["has_thesis"]))
        rows.append((f"{s['last_name']} {s['first_name']}", " ".join(str(x["value"]) for x in g1), a1, " ".join(str(x["value"]) for x in g2), a2, annual_average(a1, a2, rules)))
    return c, sub, rows


@bp.route("/class/<int:cid>.xlsx")
@role_required("teacher", "admin")
def class_xlsx(cid):
    c, sub, rows = _class_table(cid, request.args.get("subject", type=int) or 0)
    wb = Workbook()
    ws = wb.active
    ws.title = c["name"][:30]
    _sheet(ws, [t("student"), t("semester") + " I", t("avg") + " I", t("semester") + " II", t("avg") + " II", t("annual_avg")],
           [[n, a, b["final"] if b else None, d, e["final"] if e else None, f] for n, a, b, d, e, f in rows])
    audit("export_class_xlsx", "class", cid, {"subject_id": sub["id"]})
    commit()
    return _xlsx(wb, f"class-{c['name']}-{sub['name']}.xlsx".replace(" ", "_"))


@bp.route("/class/<int:cid>.pdf")
@role_required("teacher", "admin")
def class_pdf(cid):
    c, sub, rows = _class_table(cid, request.args.get("subject", type=int) or 0)

    def story(S, f, fb):
        data = [[t("student"), t("semester") + " I", t("avg"), t("semester") + " II", t("avg"), t("annual_avg")]]
        for n, a, b, d, e, an in rows:
            data.append([n, a, _fmt(b), d, _fmt(e), f"{an:g}" if an is not None else ""])
        return [Paragraph("EREZULTE", S["muted"]), Paragraph(f"{t('gradebook')} · {c['name']} · {sub['name']}", S["h1"]), Spacer(1, 10),
                _table(data, f, fb, [48 * mm, 36 * mm, 14 * mm, 36 * mm, 14 * mm, 22 * mm])]
    audit("export_class_pdf", "class", cid, {"subject_id": sub["id"]})
    commit()
    return send_file(_pdf(story, "Class report"), mimetype="application/pdf", download_name=f"class-{cid}.pdf")


@bp.route("/school/performance.xlsx")
@role_required("admin")
def school_xlsx():
    sid = g.user["school_id"]
    wb = Workbook()
    ws = wb.active
    ws.title = "Classes"
    rows = q("""SELECT c.name, COUNT(DISTINCT e.student_id) n, ROUND(AVG(g.value),2) a, COUNT(g.id) gc FROM classes c
                LEFT JOIN enrollments e ON e.class_id=c.id LEFT JOIN grades g ON g.class_id=c.id AND g.deleted=0 AND g.kind!='thesis'
                WHERE c.school_id=? GROUP BY c.id ORDER BY c.name""", (sid,))
    _sheet(ws, [t("class"), t("students"), t("avg"), t("grades")], [list(r) for r in rows])
    ws2 = wb.create_sheet("Attendance")
    att = q("""SELECT c.name, SUM(a.status='excused'), SUM(a.status='unexcused'), SUM(a.status='late') FROM classes c
               LEFT JOIN attendance a ON a.class_id=c.id WHERE c.school_id=? GROUP BY c.id ORDER BY c.name""", (sid,))
    _sheet(ws2, [t("class"), t("excused"), t("unexcused"), t("late")], [[r[0], r[1] or 0, r[2] or 0, r[3] or 0] for r in att])
    audit("export_school_xlsx", "school", sid)
    commit()
    return _xlsx(wb, "school-report.xlsx")


@bp.route("/school/performance.pdf")
@role_required("admin")
def school_pdf():
    sid = g.user["school_id"]
    school = q("SELECT * FROM schools WHERE id=?", (sid,), one=True)
    rows = q("""SELECT c.name, COUNT(DISTINCT e.student_id) n, ROUND(AVG(g.value),2) a FROM classes c
                LEFT JOIN enrollments e ON e.class_id=c.id LEFT JOIN grades g ON g.class_id=c.id AND g.deleted=0 AND g.kind!='thesis'
                WHERE c.school_id=? GROUP BY c.id ORDER BY c.name""", (sid,))

    def story(S, f, fb):
        data = [[t("class"), t("students"), t("avg")]] + [[r["name"], r["n"], r["a"] if r["a"] is not None else ""] for r in rows]
        return [Paragraph("EREZULTE", S["muted"]), Paragraph(t("official_report"), S["h1"]), Paragraph(school["name"], S["p"]), Spacer(1, 10),
                _table(data, f, fb, [70 * mm, 40 * mm, 40 * mm])]
    audit("export_school_pdf", "school", sid)
    commit()
    return send_file(_pdf(story, "School report"), mimetype="application/pdf", download_name="school-report.pdf")
