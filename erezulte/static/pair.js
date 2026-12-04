/* Keeps hidden class_id / subject_id inputs in sync with the combined "class · subject" select. Also confirm dialogs for destructive forms. */
document.addEventListener("change", function (e) {
  var s = e.target; if (!s.matches || !s.matches('select[name="_pair"]')) return;
  var p = s.value.split("|"), f = s.form; f.elements.class_id.value = p[0]; f.elements.subject_id.value = p[1];
});
document.addEventListener("submit", function (e) { var f = e.target; if (f.hasAttribute("data-confirm") && !confirm(document.documentElement.lang === "hu" ? "Biztos?" : document.documentElement.lang === "ro" ? "Sigur?" : "Are you sure?")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
