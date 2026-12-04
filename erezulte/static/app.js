(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var csrf = ($('meta[name="csrf"]') || {}).content || "";
  window.erzPost = function (url, data) { var f = new FormData(); for (var k in data) f.append(k, data[k]); f.append("_csrf", csrf);
    return fetch(url, { method: "POST", body: f, headers: { "X-Requested-With": "fetch", "X-CSRF-Token": csrf }, credentials: "same-origin" }); };

  function toast(msg) { var box = $(".toasts") || document.body.appendChild(Object.assign(document.createElement("div"), { className: "toasts", role: "status" }));
    var t = document.createElement("div"); t.className = "toast"; t.textContent = msg; box.appendChild(t); setTimeout(function () { t.remove(); }, 3600); }
  window.erzToast = toast;
  var tn = $("[data-toast]"); if (tn) toast(tn.dataset.toast);

  /* dialogs */
  document.addEventListener("click", function (e) {
    var o = e.target.closest("[data-open]");
    if (o) { var d = document.getElementById(o.dataset.open); if (!d) return;
      if (o.dataset.fill) { var data = JSON.parse(o.dataset.fill), f = $("form", d);
        if (data._action) f.action = data._action; $$("[data-edit-only]", d).forEach(function (x) { x.hidden = !data._edit; }); $$("[data-add-only]", d).forEach(function (x) { x.hidden = !!data._edit; });
        for (var k in data) { if (k[0] === "_") continue; var inp = f.elements[k]; if (inp) inp.value = data[k]; }
        var dl = $("[data-delete-form]", d); if (dl) { dl.hidden = !data._delete; if (data._delete) dl.action = data._delete; } }
      d.showModal(); var first = $("input:not([type=hidden]):not([readonly]),select,textarea", d); if (first && !("ontouchstart" in window)) first.focus(); return; }
    var c = e.target.closest("[data-close]"); if (c) { var dd = c.closest("dialog"); if (dd) dd.close(); return; }
    if (e.target.tagName === "DIALOG") e.target.close();
    if (e.target.closest("[data-print]")) { print(); return; }
    var th = e.target.closest("[data-theme-toggle]"); if (th) window.erzTheme();
  });

  /* prevent double submits */
  document.addEventListener("submit", function (e) { var f = e.target; if (f.dataset.busy) { e.preventDefault(); return; } f.dataset.busy = 1;
    $$("button[type=submit]", f).forEach(function (b) { b.setAttribute("aria-busy", "true"); setTimeout(function () { b.disabled = true; }, 0); });
    setTimeout(function () { delete f.dataset.busy; $$("button[type=submit]", f).forEach(function (b) { b.disabled = false; }); }, 6000);
    if (f.dataset.logout !== undefined && navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage("clear"); });

  /* auto-submit selects (filters, switchers) */
  document.addEventListener("change", function (e) { if (e.target.matches("[data-autosubmit]")) e.target.form.submit(); });

  /* notifications: lightweight poll (45s, only while visible, single in-flight) + optional browser notifications */
  var last = +(localStorage.getItem("erz_last_notif") || 0), inflight = false;
  function setUnread(n) { $$(".js-unread").forEach(function (b) { b.textContent = n > 99 ? "99+" : n; b.hidden = !n; }); }
  function poll() { if (inflight || document.hidden || !navigator.onLine || !$(".js-unread")) return; inflight = true;
    fetch("/api/notifications/poll?after=" + last, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) { if (r.status === 401) { location.href = "/login"; throw 0; } return r.json(); })
      .then(function (j) { setUnread(j.unread);
        if (last === 0 && !localStorage.getItem("erz_last_notif")) { last = j.max_id; localStorage.setItem("erz_last_notif", last); return; }
        if (j.items.length && "Notification" in window && Notification.permission === "granted") j.items.forEach(function (n) { try { var x = new Notification(n.title, { body: n.body, icon: "/static/icons/icon-192.png", tag: "erz-" + n.id }); x.onclick = function () { focus(); location.href = n.link || "/notifications"; }; } catch (e) {} });
        if (j.items.length) { toast(j.items[0].title); last = Math.max(last, j.max_id); localStorage.setItem("erz_last_notif", last); } })
      .catch(function () {}).then(function () { inflight = false; }); }
  setInterval(poll, 45000); document.addEventListener("visibilitychange", function () { if (!document.hidden) poll(); }); setTimeout(poll, 1500);
  var en = $("[data-enable-notify]"); if (en) { if (!("Notification" in window)) en.hidden = true; else { var upd = function () { en.textContent = Notification.permission === "granted" ? en.dataset.on : en.dataset.off; en.disabled = Notification.permission === "denied"; }; upd();
    en.addEventListener("click", function () { Notification.requestPermission().then(upd); }); } }

  /* offline banner */
  function net() { document.body.classList.toggle("is-offline", !navigator.onLine); } addEventListener("online", net); addEventListener("offline", net); net();

  /* keyboard: "/" focuses search, alt+1..9 jumps through navigation, Esc closes dialogs (native) */
  document.addEventListener("keydown", function (e) {
    var tag = (e.target.tagName || "").toLowerCase(); if (/input|textarea|select/.test(tag) || e.target.isContentEditable) return;
    if (e.key === "/") { var s = $("input[type=search]"); if (s) { e.preventDefault(); s.focus(); } }
    if (e.altKey && /^[1-9]$/.test(e.key)) { var a = $$(".side nav .nav-a")[+e.key - 1]; if (a) { e.preventDefault(); location.href = a.href; } }
  });

  /* service worker (PWA / offline reading of previously opened pages) */
  if ("serviceWorker" in navigator) addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });

  /* gradebook: live character counters etc. are not needed; keep JS minimal */
})();
