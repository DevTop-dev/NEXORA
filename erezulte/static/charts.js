/* Tiny dependency-free SVG chart library: line, bar, grouped bar, stacked bar, trend. Animated, accessible, theme-aware. */
(function () {
  var NS = "http://www.w3.org/2000/svg", PAL = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#06b6d4", "#8b5cf6", "#ec4899", "#84cc16", "#64748b"];
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function el(n, a, p) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
  function nice(max) { if (max <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function tipFor(host) {
    var t = document.createElement("div"); t.className = "ct"; host.appendChild(t);
    return { show: function (x, y, h) { t.innerHTML = h; t.style.left = x + "px"; t.style.top = y + "px"; t.style.opacity = 1; }, hide: function () { t.style.opacity = 0; } };
  }
  function base(host, W, H, label) {
    var s = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": label || "chart" });
    host.innerHTML = ""; host.classList.remove("skeleton"); host.appendChild(s); return s;
  }
  function yaxis(s, W, H, m, min, max, steps) {
    for (var i = 0; i <= steps; i++) {
      var v = min + (max - min) * i / steps, y = m.t + (H - m.t - m.b) * (1 - i / steps);
      el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, class: "grid-l" }, s);
      var t = el("text", { x: m.l - 8, y: y + 3.5, "text-anchor": "end", class: "ax" }, s); t.textContent = (Math.round(v * 10) / 10);
    }
  }
  function legend(host, items) {
    if (items.length < 2) return; var l = document.createElement("div"); l.className = "legend";
    items.forEach(function (i) { var sp = document.createElement("span"); sp.innerHTML = '<i style="background:' + i.color + '"></i>' + i.name; l.appendChild(sp); }); host.appendChild(l);
  }
  var R = {
    line: function (host, c) {
      var W = 640, H = 260, m = { l: 34, r: 14, t: 12, b: 28 }, s = base(host, W, H, c.label), tip = tipFor(host);
      var all = []; c.series.forEach(function (se) { se.points.forEach(function (p) { p.t = Date.parse(p.x); all.push(p); }); });
      if (!all.length) { host.innerHTML = '<div class="empty small">—</div>'; return; }
      var min = c.min != null ? c.min : 1, max = c.max != null ? c.max : 10;
      var t0 = Math.min.apply(0, all.map(function (p) { return p.t; })), t1 = Math.max.apply(0, all.map(function (p) { return p.t; })); if (t1 === t0) t1 = t0 + 864e5;
      yaxis(s, W, H, m, min, max, 4);
      var X = function (t) { return m.l + (W - m.l - m.r) * (t - t0) / (t1 - t0); }, Y = function (v) { return m.t + (H - m.t - m.b) * (1 - (v - min) / (max - min)); };
      [0, 1, 2, 3].forEach(function (i) { var t = t0 + (t1 - t0) * i / 3, d = new Date(t), tx = el("text", { x: X(t), y: H - 8, "text-anchor": i === 0 ? "start" : i === 3 ? "end" : "middle", class: "ax" }, s); tx.textContent = (d.getDate()) + "." + (d.getMonth() + 1); });
      var leg = [];
      c.series.forEach(function (se, si) {
        var col = se.color || PAL[si % PAL.length]; leg.push({ name: se.name, color: col });
        var pts = se.points.slice().sort(function (a, b) { return a.t - b.t; });
        if (pts.length > 1) {
          var d = pts.map(function (p, i) { return (i ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.y).toFixed(1); }).join(" ");
          var path = el("path", { d: d, fill: "none", stroke: col, "stroke-width": 2.4, "stroke-linejoin": "round", "stroke-linecap": "round" }, s);
          if (!reduce) { var L = path.getTotalLength ? path.getTotalLength() : 600; path.style.strokeDasharray = L; path.style.strokeDashoffset = L; path.getBoundingClientRect(); path.style.transition = "stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)"; requestAnimationFrame(function () { path.style.strokeDashoffset = 0; }); }
        }
        pts.forEach(function (p) {
          var dot = el("circle", { cx: X(p.t), cy: Y(p.y), r: 4.5, fill: col, stroke: "var(--surface)", "stroke-width": 2, tabindex: 0 }, s);
          var show = function () { tip.show(X(p.t) / W * host.clientWidth, Y(p.y) / H * (host.clientWidth * H / W), "<b>" + p.y + "</b> · " + (se.name || "") + " · " + p.x); };
          dot.addEventListener("mouseenter", show); dot.addEventListener("focus", show); dot.addEventListener("mouseleave", tip.hide); dot.addEventListener("blur", tip.hide);
        });
      });
      legend(host, leg);
    },
    bar: function (host, c) {
      var d = c.data; if (!d.length) { host.innerHTML = '<div class="empty small">—</div>'; return; }
      var W = 640, H = 240, m = { l: 34, r: 10, t: 12, b: 44 }, s = base(host, W, H, c.label), tip = tipFor(host);
      var max = c.max || nice(Math.max.apply(0, d.map(function (x) { return x.value || 0; })) * 1.05 || 1);
      yaxis(s, W, H, m, 0, max, 4); var bw = (W - m.l - m.r) / d.length;
      d.forEach(function (x, i) {
        var h = (H - m.t - m.b) * ((x.value || 0) / max), bx = m.l + bw * i + bw * .18, w = bw * .64, col = x.color || "var(--text)";
        var r = el("rect", { x: bx, y: H - m.b, width: w, height: 0, rx: 5, fill: col, opacity: .92, tabindex: 0 }, s);
        var go = function () { r.setAttribute("y", H - m.b - h); r.setAttribute("height", h); }; if (reduce) go(); else { r.style.transition = "all .6s cubic-bezier(.2,.8,.2,1) " + (i * 25) + "ms"; requestAnimationFrame(function () { requestAnimationFrame(go); }); }
        var sh = function () { tip.show((bx + w / 2) / W * host.clientWidth, (H - m.b - h) / H * (host.clientWidth * H / W), "<b>" + (x.value == null ? "—" : x.value) + "</b> · " + x.label); };
        r.addEventListener("mouseenter", sh); r.addEventListener("focus", sh); r.addEventListener("mouseleave", tip.hide); r.addEventListener("blur", tip.hide);
        var t = el("text", { x: bx + w / 2, y: H - m.b + 14, "text-anchor": "middle", class: "ax" }, s); var lb = x.label; t.textContent = lb.length > (d.length > 8 ? 6 : 11) ? lb.slice(0, d.length > 8 ? 5 : 10) + "…" : lb;
      });
    },
    gbar: function (host, c) {
      var d = c.data; if (!d.length) { host.innerHTML = '<div class="empty small">—</div>'; return; }
      var W = 640, H = 260, m = { l: 34, r: 10, t: 12, b: 48 }, s = base(host, W, H, c.label), tip = tipFor(host), max = c.max || 10;
      yaxis(s, W, H, m, 0, max, 5); var bw = (W - m.l - m.r) / d.length;
      d.forEach(function (x, i) {
        [["s1", .5], ["s2", 1]].forEach(function (k, j) {
          var v = x[k[0]]; if (v == null) return; var h = (H - m.t - m.b) * v / max, w = bw * .3, bx = m.l + bw * i + bw * .2 + j * (w + 3);
          var r = el("rect", { x: bx, y: H - m.b - h, width: w, height: h, rx: 4, fill: x.color || "var(--text)", opacity: k[1], tabindex: 0 }, s);
          var sh = function () { tip.show((bx + w / 2) / W * host.clientWidth, (H - m.b - h) / H * (host.clientWidth * H / W), "<b>" + v + "</b> · " + x.label + " · " + (j ? c.l2 : c.l1)); };
          r.addEventListener("mouseenter", sh); r.addEventListener("focus", sh); r.addEventListener("mouseleave", tip.hide);
        });
        var t = el("text", { x: m.l + bw * i + bw / 2, y: H - m.b + 14, "text-anchor": "middle", class: "ax" }, s); t.textContent = x.label.length > 8 ? x.label.slice(0, 7) + "…" : x.label;
      });
      var l = document.createElement("div"); l.className = "legend"; l.innerHTML = '<span><i style="background:var(--text);opacity:.5"></i>' + c.l1 + '</span><span><i style="background:var(--text)"></i>' + c.l2 + "</span>"; host.appendChild(l);
    },
    stack: function (host, c) {
      var d = c.data; if (!d.length) { host.innerHTML = '<div class="empty small">—</div>'; return; }
      var keys = c.keys, cols = c.colors, W = 640, H = 240, m = { l: 34, r: 10, t: 12, b: 30 }, s = base(host, W, H, c.label), tip = tipFor(host);
      var max = nice(Math.max.apply(0, d.map(function (x) { return keys.reduce(function (a, k) { return a + (x[k] || 0); }, 0); })) * 1.05 || 1);
      yaxis(s, W, H, m, 0, max, 4); var bw = (W - m.l - m.r) / d.length;
      d.forEach(function (x, i) {
        var y = H - m.b, bx = m.l + bw * i + bw * .2, w = bw * .6;
        keys.forEach(function (k, ki) { var v = x[k] || 0; if (!v) return; var h = (H - m.t - m.b) * v / max; y -= h;
          var r = el("rect", { x: bx, y: y, width: w, height: h, fill: cols[ki], rx: 3, tabindex: 0 }, s); var yy = y;
          var sh = function () { tip.show((bx + w / 2) / W * host.clientWidth, yy / H * (host.clientWidth * H / W), "<b>" + v + "</b> · " + c.names[ki] + " · " + x.label); };
          r.addEventListener("mouseenter", sh); r.addEventListener("focus", sh); r.addEventListener("mouseleave", tip.hide); });
        var t = el("text", { x: bx + w / 2, y: H - 10, "text-anchor": "middle", class: "ax" }, s); t.textContent = x.label.slice(2);
      });
      legend(host, c.names.map(function (n, i) { return { name: n, color: cols[i] }; }));
    },
    trend: function (host, c) {
      var d = c.data; if (!d.length) { host.innerHTML = '<div class="empty small">—</div>'; return; }
      var W = 640, H = 220, m = { l: 34, r: 14, t: 12, b: 28 }, s = base(host, W, H, c.label), tip = tipFor(host), min = c.min != null ? c.min : 0, max = c.max != null ? c.max : 10;
      yaxis(s, W, H, m, min, max, 4);
      var X = function (i) { return d.length === 1 ? W / 2 : m.l + (W - m.l - m.r) * i / (d.length - 1); }, Y = function (v) { return m.t + (H - m.t - m.b) * (1 - (v - min) / (max - min)); };
      var line = d.map(function (p, i) { return (i ? "L" : "M") + X(i) + " " + Y(p.value); }).join(" ");
      if (d.length > 1) { el("path", { d: line + " L" + X(d.length - 1) + " " + (H - m.b) + " L" + X(0) + " " + (H - m.b) + "Z", fill: "var(--text)", opacity: .06 }, s); el("path", { d: line, fill: "none", stroke: "var(--text)", "stroke-width": 2.4, "stroke-linecap": "round", "stroke-linejoin": "round" }, s); }
      d.forEach(function (p, i) { var c2 = el("circle", { cx: X(i), cy: Y(p.value), r: 4.5, fill: "var(--text)", stroke: "var(--surface)", "stroke-width": 2, tabindex: 0 }, s);
        var sh = function () { tip.show(X(i) / W * host.clientWidth, Y(p.value) / H * (host.clientWidth * H / W), "<b>" + p.value + "</b> · " + p.label); }; c2.addEventListener("mouseenter", sh); c2.addEventListener("focus", sh); c2.addEventListener("mouseleave", tip.hide);
        var t = el("text", { x: X(i), y: H - 8, "text-anchor": "middle", class: "ax" }, s); t.textContent = p.label.slice(2); });
    }
  };
  function init(root) {
    (root || document).querySelectorAll(".chart[data-chart]").forEach(function (h) {
      if (h.dataset.done) return; var c; try { c = JSON.parse(h.dataset.chart); } catch (e) { return; }
      var run = function () { if (h.dataset.done) return; h.dataset.done = 1; try { R[c.type](h, c); } catch (e) { h.innerHTML = '<div class="empty small">—</div>'; } };
      if ("IntersectionObserver" in window) { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); run(); } }, { rootMargin: "120px" }); io.observe(h); } else run();
    });
  }
  window.erzCharts = init; document.addEventListener("DOMContentLoaded", function () { init(); });
})();
