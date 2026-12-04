import {
  CHANNELS, REGIONS, bucketize, channelTotals, detectAnomalies, forecastRevenue, funnel, monthly,
  pctChange, regionTotals, slice, summarize, weekdayProfile, channelColor,
  type Day, type RangeKey,
} from "./data";
import { fmtDelta, fmtMoney, fmtNum, fmtPct, uid } from "./utils";

/* ---------- Block model (rendered by <AIBlocks/>) ---------- */
export type Block =
  | { type: "text"; text: string }
  | { type: "metrics"; items: { label: string; value: string; delta?: number; invert?: boolean }[] }
  | { type: "chart"; title: string; kind: "area" | "bar" | "line" | "forecast"; data: Record<string, string | number | null>[]; series: { key: string; name: string; color: string }[]; money?: boolean }
  | { type: "table"; title?: string; columns: string[]; rows: (string | number)[][] }
  | { type: "recs"; items: { title: string; detail: string; impact: "High" | "Medium" | "Low" }[] };

export interface AIResponse { title: string; blocks: Block[]; steps: string[]; topic: string }

export const SUGGESTED_PROMPTS = [
  "Summarize business performance for the last 30 days",
  "Why did revenue change versus the previous period?",
  "Which channels are growing fastest?",
  "Forecast revenue for the next quarter",
  "Where are we losing customers?",
  "Show anomalies in recent revenue",
  "How does our funnel convert?",
  "Which region should we invest in?",
];

const has = (q: string, ...w: string[]) => w.some((x) => q.includes(x));

function periodFromQuestion(q: string): RangeKey {
  if (has(q, "7 day", "7d", "week")) return "7d";
  if (has(q, "90", "quarter", "3 month", "three month")) return "90d";
  if (has(q, "year", "12 month", "annual", "12m")) return "12m";
  return "30d";
}
const periodName = (r: RangeKey) => ({ "7d": "the last 7 days", "30d": "the last 30 days", "90d": "the last 90 days", "12m": "the last 12 months", "24m": "the last 24 months" }[r]);

export function answer(question: string, ds: Day[]): AIResponse {
  const q = question.toLowerCase();
  const range = periodFromQuestion(q);
  const { cur, prev } = slice(ds, range);
  const s = summarize(cur, ds), p = summarize(prev, ds);
  const label = periodName(range);
  const revD = pctChange(s.revenue, p.revenue);
  const trend = bucketize(cur);

  const metrics: Block = {
    type: "metrics",
    items: [
      { label: "Revenue", value: fmtMoney(s.revenue), delta: revD },
      { label: "MRR", value: fmtMoney(s.mrr), delta: pctChange(s.mrr, p.mrr) },
      { label: "Active customers", value: fmtNum(s.active), delta: pctChange(s.active, p.active) },
      { label: "Monthly churn", value: fmtPct(s.churnRate, 2), delta: pctChange(s.churnRate, p.churnRate), invert: true },
    ],
  };

  /* ---- forecast ---- */
  if (has(q, "forecast", "predict", "projection", "next quarter", "next month", "outlook", "will we")) {
    const f = forecastRevenue(ds, 3);
    const next = f.points.filter((x) => x.forecast !== null).slice(1);
    const total = next.reduce((a, x) => a + (x.forecast ?? 0), 0);
    const lo = next.reduce((a, x) => a + (x.lo ?? 0), 0), hi = next.reduce((a, x) => a + (x.hi ?? 0), 0);
    return {
      topic: "forecast", title: "Revenue forecast · next 3 months",
      steps: ["Reading 12 months of revenue history", "Fitting trend and seasonality", "Computing 80% confidence band"],
      blocks: [
        { type: "text", text: `Based on the trailing 12 full months, I project **${fmtMoney(total)}** of revenue over the next quarter (80% range ${fmtMoney(lo)} – ${fmtMoney(hi)}). Monthly revenue is growing by roughly **${fmtMoney(f.slope)} per month**, and the model's typical error is ${fmtMoney(f.resid)}.` },
        { type: "chart", title: "Monthly revenue — actual vs forecast", kind: "forecast", money: true,
          data: f.points.map((x) => ({ label: x.label, actual: x.actual ?? null, forecast: x.forecast, lo: x.lo, hi: x.hi })),
          series: [{ key: "actual", name: "Actual", color: "#ededee" }, { key: "forecast", name: "Forecast", color: "#338ced" }] },
        { type: "recs", items: [
          { title: "Pre-commit capacity for the upper band", detail: "Align onboarding and support hiring with the high case so a strong quarter does not degrade customer experience.", impact: "Medium" },
          { title: "Protect the floor", detail: "Prioritise renewals due inside the quarter; a 1 pt churn improvement is worth more than the forecast error.", impact: "High" },
        ] },
      ],
    };
  }

  /* ---- churn / retention ---- */
  if (has(q, "churn", "retention", "losing", "cancel", "retain")) {
    const churnCh = CHANNELS.map((c, i) => ({ c, share: cur.reduce((a, d) => a + d.ch[c], 0) / s.revenue, i }));
    const worstTrend = [...trend].sort((a, b) => b.churned - a.churned)[0];
    return {
      topic: "churn", title: "Churn & retention analysis",
      steps: ["Aggregating cancellations", "Comparing against previous period", "Ranking risk segments"],
      blocks: [
        { type: "text", text: `Monthly churn is **${fmtPct(s.churnRate, 2)}** over ${label}, ${s.churnRate > p.churnRate ? "up" : "down"} from ${fmtPct(p.churnRate, 2)} previously. You lost **${fmtNum(s.churned)} customers** while adding ${fmtNum(s.newCustomers)}, a net change of ${s.newCustomers - s.churned >= 0 ? "+" : "−"}${fmtNum(Math.abs(s.newCustomers - s.churned))}. Net revenue retention is modelled at **${fmtPct(s.nrr)}**.` },
        metrics,
        { type: "chart", title: "Customers churned", kind: "bar", data: trend.map((b) => ({ label: b.label, churned: b.churned })), series: [{ key: "churned", name: "Churned", color: "#e76624" }] },
        { type: "table", title: "Revenue exposure by channel", columns: ["Channel", "Share of revenue", "Risk note"],
          rows: churnCh.map(({ c, share }) => [c, fmtPct(share * 100), c === "Self-serve" ? "Highest logo churn, lowest revenue impact" : c === "Enterprise" ? "Low logo churn, high revenue impact per loss" : "Moderate"]) },
        { type: "recs", items: [
          { title: "Launch a save-play for at-risk accounts", detail: `The heaviest churn period was around ${worstTrend?.label}. Trigger outreach when seat usage drops 30% week over week.`, impact: "High" },
          { title: "Move self-serve to annual billing", detail: "Annual commitments typically reduce monthly logo churn by a third in cohorts like yours.", impact: "Medium" },
        ] },
      ],
    };
  }

  /* ---- channels ---- */
  if (has(q, "channel", "segment", "source", "growing fastest", "mix")) {
    const rows = CHANNELS.map((c) => {
      const a = cur.reduce((x, d) => x + d.ch[c], 0), b = prev.reduce((x, d) => x + d.ch[c], 0);
      return { c, a, g: pctChange(a, b), share: (a / s.revenue) * 100 };
    }).sort((x, y) => y.g - x.g);
    const top = rows[0], big = [...rows].sort((x, y) => y.a - x.a)[0];
    return {
      topic: "channels", title: "Channel performance",
      steps: ["Splitting revenue by channel", "Computing period-over-period growth", "Scoring concentration risk"],
      blocks: [
        { type: "text", text: `**${top.c}** is growing fastest at ${fmtDelta(top.g)} over ${label}, reaching ${fmtMoney(top.a)}. **${big.c}** remains the largest channel at ${fmtPct(big.share)} of revenue${big.share > 40 ? " — a concentration worth watching" : ""}.` },
        { type: "chart", title: "Revenue by channel", kind: "area", money: true, data: trend.map((b) => ({ label: b.label, ...b.ch })), series: CHANNELS.map((c) => ({ key: c, name: c, color: channelColor(c) })) },
        { type: "table", columns: ["Channel", "Revenue", "Share", "vs previous"], rows: rows.map((r) => [r.c, fmtMoney(r.a), fmtPct(r.share), fmtDelta(r.g)]) },
        { type: "recs", items: [
          { title: `Double down on ${top.c}`, detail: "Re-allocate 10–15% of next quarter's acquisition budget toward the fastest-compounding channel.", impact: "High" },
          { title: `De-risk ${big.c} concentration`, detail: "Set a ceiling on any single channel at 40% of revenue and track it in the weekly review.", impact: "Medium" },
        ] },
      ],
    };
  }

  /* ---- regions ---- */
  if (has(q, "region", "geo", "country", "market", "invest", "where should")) {
    const rows = REGIONS.map((r) => {
      const a = cur.reduce((x, d) => x + d.rg[r], 0), b = prev.reduce((x, d) => x + d.rg[r], 0);
      return { r, a, g: pctChange(a, b), share: (a / s.revenue) * 100 };
    });
    const best = [...rows].sort((x, y) => y.g - x.g)[0];
    return {
      topic: "regions", title: "Regional performance",
      steps: ["Mapping revenue to regions", "Comparing growth rates", "Ranking investment candidates"],
      blocks: [
        { type: "text", text: `**${best.r}** shows the strongest momentum (${fmtDelta(best.g)} over ${label}) on ${fmtPct(best.share)} of revenue — the clearest candidate for additional investment. ${rows[0].r === best.r ? "" : `${[...rows].sort((x, y) => y.a - x.a)[0].r} is still the largest market.`}` },
        { type: "chart", title: "Revenue by region", kind: "bar", money: true, data: [...rows].sort((a, b) => b.a - a.a).map((r) => ({ label: r.r, revenue: r.a })), series: [{ key: "revenue", name: "Revenue", color: "#ededee" }] },
        { type: "table", columns: ["Region", "Revenue", "Share", "Growth"], rows: rows.sort((a, b) => b.g - a.g).map((r) => [r.r, fmtMoney(r.a), fmtPct(r.share), fmtDelta(r.g)]) },
      ],
    };
  }

  /* ---- anomalies ---- */
  if (has(q, "anomal", "spike", "drop", "unusual", "outlier", "dip")) {
    const an = detectAnomalies(ds, 60);
    return {
      topic: "anomalies", title: "Anomaly scan · last 60 days",
      steps: ["Building a weekday-aware baseline", "Scoring each day by z-score", "Filtering significant deviations"],
      blocks: an.length === 0
        ? [{ type: "text", text: "No statistically significant anomalies (|z| ≥ 3) were detected in the last 60 days. Revenue is behaving within its expected weekly pattern." }]
        : [
            { type: "text", text: `I found **${an.length} unusual day${an.length > 1 ? "s" : ""}** in the last 60 days, scored against a weekday-aware 8-week baseline.` },
            { type: "table", columns: ["Date", "Revenue", "Expected", "Deviation"], rows: an.slice(-6).reverse().map((a) => [a.date, fmtMoney(a.value), fmtMoney(a.expected), `${a.z >= 0 ? "+" : "−"}${Math.abs(a.z).toFixed(1)}σ`]) },
            { type: "recs", items: [{ title: "Annotate the drivers", detail: "Attach campaign and release notes to flagged days so the next scan can separate marketing lift from incidents.", impact: "Low" }] },
          ],
    };
  }

  /* ---- funnel ---- */
  if (has(q, "funnel", "convert", "conversion", "signup", "sign-up", "acquisition", "trial")) {
    const f = funnel(cur);
    const worst = f.slice(1).sort((a, b) => a.rate - b.rate)[0];
    return {
      topic: "funnel", title: "Acquisition funnel",
      steps: ["Tracing visitors to paying customers", "Measuring step conversion", "Finding the largest drop-off"],
      blocks: [
        { type: "text", text: `Overall conversion from visitor to paying customer is **${fmtPct(s.conversion, 2)}** over ${label}. The weakest step is **${worst.name}** at ${fmtPct(worst.rate)} step conversion.` },
        { type: "table", columns: ["Stage", "Volume", "Step conversion", "Overall"], rows: f.map((x) => [x.name, fmtNum(x.value), x.name === "Visitors" ? "—" : fmtPct(x.rate), fmtPct(x.overall, 2)]) },
        { type: "recs", items: [{ title: `Fix the ${worst.name.toLowerCase()} step`, detail: "Instrument the drop-off with session replays and test a shortened path; a 10% lift here compounds through every later stage.", impact: "High" }] },
      ],
    };
  }

  /* ---- why / drivers ---- */
  if (has(q, "why", "driver", "explain", "reason", "change", "versus", "vs", "compare")) {
    const drivers = CHANNELS.map((c) => ({ c, delta: cur.reduce((a, d) => a + d.ch[c], 0) - prev.reduce((a, d) => a + d.ch[c], 0) })).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const total = s.revenue - p.revenue;
    return {
      topic: "drivers", title: "What drove the change",
      steps: ["Diffing the two periods", "Attributing change to channels", "Checking customer volume effects"],
      blocks: [
        { type: "text", text: `Revenue is ${fmtDelta(revD)} (${total >= 0 ? "+" : "−"}${fmtMoney(Math.abs(total))}) versus the previous period. **${drivers[0].c}** contributed the most movement at ${drivers[0].delta >= 0 ? "+" : "−"}${fmtMoney(Math.abs(drivers[0].delta))}${drivers[0].delta && total ? `, about ${Math.round((drivers[0].delta / total) * 100)}% of the net change` : ""}. Customer count moved ${fmtDelta(pctChange(s.active, p.active))} while ARPU moved ${fmtDelta(pctChange(s.arpu, p.arpu))}.` },
        { type: "chart", title: "Contribution to change by channel", kind: "bar", money: true, data: drivers.map((d) => ({ label: d.c, change: d.delta })), series: [{ key: "change", name: "Change", color: "#ededee" }] },
        metrics,
      ],
    };
  }

  /* ---- default: executive summary ---- */
  const chRows = channelTotals(cur).sort((a, b) => b.value - a.value);
  const rgRows = regionTotals(cur);
  const wp = [...weekdayProfile(cur)].sort((a, b) => b.avg - a.avg)[0];
  return {
    topic: "summary", title: `Performance summary · ${label}`,
    steps: ["Collecting revenue, customer and funnel data", "Comparing against the previous period", "Drafting recommendations"],
    blocks: [
      { type: "text", text: `Revenue was **${fmtMoney(s.revenue)}** over ${label}, ${fmtDelta(revD)} versus the previous period. **${chRows[0].name}** led with ${fmtPct((chRows[0].value / s.revenue) * 100)} of revenue and **${rgRows[0].name}** was the largest region. You added ${fmtNum(s.newCustomers)} customers against ${fmtNum(s.churned)} churned, ending at ${fmtNum(s.active)} active. ${wp.name} is your strongest trading day.` },
      metrics,
      { type: "chart", title: "Revenue", kind: "area", money: true, data: trend.map((b) => ({ label: b.label, revenue: b.revenue })), series: [{ key: "revenue", name: "Revenue", color: "#ededee" }] },
      { type: "recs", items: [
        { title: revD >= 0 ? "Reinvest the momentum" : "Stabilise the top line", detail: revD >= 0 ? `Growth is healthy; shift incremental budget to ${chRows[0].name} and ${rgRows[0].name}.` : "Revenue is below the prior period. Review pipeline velocity and recent pricing changes first.", impact: "High" },
        { title: "Tighten retention", detail: `Monthly churn sits at ${fmtPct(s.churnRate, 2)}. A save-play on at-risk accounts is the highest-leverage lever.`, impact: "Medium" },
      ] },
    ],
  };
}

/* ---------- Dashboard insights ---------- */
export interface Insight { id: string; tone: "positive" | "warning" | "info"; title: string; body: string; prompt: string }

export function generateInsights(ds: Day[], range: RangeKey): Insight[] {
  const { cur, prev } = slice(ds, range);
  const s = summarize(cur, ds), p = summarize(prev, ds);
  const out: Insight[] = [];
  const chg = CHANNELS.map((c) => ({ c, g: pctChange(cur.reduce((a, d) => a + d.ch[c], 0), prev.reduce((a, d) => a + d.ch[c], 0)) })).sort((a, b) => b.g - a.g);
  out.push({ id: "top-channel", tone: "positive", title: `${chg[0].c} is accelerating`, body: `Revenue from ${chg[0].c} grew ${fmtDelta(chg[0].g)} versus the previous period — the fastest of any channel.`, prompt: "Which channels are growing fastest?" });
  if (s.churnRate > p.churnRate * 1.03) out.push({ id: "churn-up", tone: "warning", title: "Churn is trending up", body: `Monthly churn moved from ${fmtPct(p.churnRate, 2)} to ${fmtPct(s.churnRate, 2)}. Review accounts with falling usage.`, prompt: "Where are we losing customers?" });
  else out.push({ id: "churn-ok", tone: "positive", title: "Retention is holding", body: `Monthly churn is ${fmtPct(s.churnRate, 2)}, ${s.churnRate <= p.churnRate ? "improving on" : "in line with"} the previous period.`, prompt: "Where are we losing customers?" });
  const an = detectAnomalies(ds, 30);
  if (an.length) { const a = an[an.length - 1]; out.push({ id: "anomaly", tone: "info", title: `Unusual revenue on ${a.date.slice(5)}`, body: `${fmtMoney(a.value)} against an expected ${fmtMoney(a.expected)} (${a.z >= 0 ? "+" : "−"}${Math.abs(a.z).toFixed(1)}σ).`, prompt: "Show anomalies in recent revenue" }); }
  const top = channelTotals(cur).sort((a, b) => b.value - a.value)[0];
  if (top.value / s.revenue > 0.4) out.push({ id: "concentration", tone: "warning", title: "Revenue concentration", body: `${top.name} accounts for ${fmtPct((top.value / s.revenue) * 100)} of revenue. Diversifying reduces downside risk.`, prompt: "Which channels are growing fastest?" });
  const f = forecastRevenue(ds, 1); const nx = f.points[f.points.length - 1].forecast ?? 0;
  out.push({ id: "forecast", tone: "info", title: "Next month outlook", body: `Projected revenue of ${fmtMoney(nx)} next month at the current trend.`, prompt: "Forecast revenue for the next quarter" });
  return out.slice(0, 5);
}

/* ---------- Reports ---------- */
export interface Report { id: string; kind: ReportKind; title: string; createdAt: string; range: RangeKey; blocks: Block[] }
export type ReportKind = "executive" | "growth" | "retention" | "channels" | "snapshot";
export const REPORT_TEMPLATES: { kind: ReportKind; title: string; desc: string; prompt: string }[] = [
  { kind: "executive", title: "Executive summary", desc: "Headline KPIs, drivers and priorities for leadership.", prompt: "Summarize business performance" },
  { kind: "growth", title: "Growth & forecast", desc: "Momentum, funnel efficiency and a 3-month projection.", prompt: "Forecast revenue for the next quarter" },
  { kind: "retention", title: "Retention & risk", desc: "Churn, exposure by segment and recommended save-plays.", prompt: "Where are we losing customers?" },
  { kind: "channels", title: "Channel & region mix", desc: "Where revenue comes from and where to invest next.", prompt: "Which channels are growing fastest?" },
];

export function buildReport(kind: ReportKind, ds: Day[], range: RangeKey): Report {
  const tpl = REPORT_TEMPLATES.find((t) => t.kind === kind)!;
  const blocks: Block[] = [];
  const add = (q: string) => answer(`${q} ${periodName(range)}`, ds).blocks.forEach((b) => blocks.push(b));
  if (kind === "executive") { add(tpl.prompt); add("why did revenue change versus the previous period"); }
  if (kind === "growth") { add("how does our funnel convert"); add(tpl.prompt); }
  if (kind === "retention") { add(tpl.prompt); add("show anomalies"); }
  if (kind === "channels") { add(tpl.prompt); add("which region should we invest in"); }
  return { id: uid("rpt"), kind, title: `${tpl.title} · ${periodName(range)}`, createdAt: new Date().toISOString(), range, blocks };
}

export const monthlySeries = (ds: Day[]) => monthly(ds);
