"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BookmarkPlus, Download, Printer } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { AreaSeriesChart, BarsChart, Legend, LinesChart } from "@/components/charts";
import { Delta } from "@/components/ai-blocks";
import { Button, Segmented, Select, Skeleton, useMounted } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useDoc } from "@/lib/use-doc";
import type { Block, Report } from "@/lib/ai";
import { logActivity } from "@/lib/activity";
import {
  CHANNELS, REGIONS, SERIES_COLORS, bucketize, channelColor, cohortMatrix, funnel, getDataset, monthly, pctChange, slice, summarize, RANGES, type RangeKey,
} from "@/lib/data";
import { exportCSV, exportJSON } from "@/lib/export";
import { cn, fmtMoney, fmtNum, fmtPct, uid } from "@/lib/utils";
import { useToast } from "@/components/toast";

type Metric = "revenue" | "newCustomers" | "active" | "visitors";
const METRICS: { value: Metric; label: string; money?: boolean }[] = [
  { value: "revenue", label: "Revenue", money: true }, { value: "newCustomers", label: "New customers" }, { value: "active", label: "Active customers" }, { value: "visitors", label: "Visitors" },
];

function Section({ title, sub, actions, children }: { title: string; sub?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="surface min-w-0 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-[15px] font-medium">{title}</h2>{sub && <p className="mt-1 text-[13px] text-fg-mute">{sub}</p>}</div>{actions}
      </div>
      {children}
    </motion.section>
  );
}

function Heatmap() {
  const rows = useMemo(() => cohortMatrix(), []);
  const [hover, setHover] = useState<{ c: string; m: number; v: number } | null>(null);
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-1 text-center text-[11px]">
          <thead><tr><th className="w-20 text-left font-medium text-fg-mute">Cohort</th>{Array.from({ length: 10 }, (_, i) => <th key={i} className="font-mono font-normal text-fg-mute">M{i}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="text-left text-[12px] text-fg-dim">{r.label}<span className="ml-1.5 text-fg-faint">{r.size}</span></td>
                {r.values.slice(0, 10).map((v, i) => (
                  <td key={i} onMouseEnter={() => v != null && setHover({ c: r.label, m: i, v })} onMouseLeave={() => setHover(null)} className="h-9 rounded-md tabular transition-transform hover:scale-105"
                    style={v == null ? { background: "rgba(255,255,255,0.02)" } : { background: `rgba(255,255,255,${0.06 + ((v - 55) / 45) * 0.62})`, color: v > 82 ? "#09090b" : "#d4d4d8" }}>
                    {v == null ? "" : `${Math.round(v)}`}
                  </td>))}
              </tr>))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 h-4 text-xs text-fg-mute" aria-live="polite">{hover ? `${hover.c} cohort · month ${hover.m}: ${hover.v.toFixed(1)}% of customers retained` : "Hover a cell for detail. Lighter = higher retention."}</p>
    </div>
  );
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const mounted = useMounted();
  const ds = useMemo(() => (mounted ? getDataset() : []), [mounted]);
  const reports = useDoc<Report[]>("reports", []);
  const [range, setRange] = useState<RangeKey>("90d");
  const [metric, setMetric] = useState<Metric>("revenue");
  const [seg, setSeg] = useState<"channel" | "region">("channel");
  const [hidden, setHidden] = useState<string[]>([]);
  const m = METRICS.find((x) => x.value === metric)!;

  const view = useMemo(() => {
    if (!ds.length) return null;
    const { cur, prev } = slice(ds, range);
    const a = bucketize(cur), b = bucketize(prev);
    const sc = summarize(cur, ds), sp = summarize(prev, ds);
    const compare = a.map((x, i) => ({ label: x.label, current: x[metric], previous: b[i] ? b[i][metric] : null }));
    const rows = [
      { k: "Revenue", c: sc.revenue, p: sp.revenue, f: fmtMoney }, { k: "MRR", c: sc.mrr, p: sp.mrr, f: fmtMoney }, { k: "New customers", c: sc.newCustomers, p: sp.newCustomers, f: fmtNum },
      { k: "Churned customers", c: sc.churned, p: sp.churned, f: fmtNum, inv: true }, { k: "Monthly churn", c: sc.churnRate, p: sp.churnRate, f: (n: number) => fmtPct(n, 2), inv: true },
      { k: "ARPU", c: sc.arpu, p: sp.arpu, f: fmtMoney }, { k: "Visitors", c: sc.visitors, p: sp.visitors, f: (n: number) => fmtNum(n, true) }, { k: "Visitor → paying", c: sc.conversion, p: sp.conversion, f: (n: number) => fmtPct(n, 2) },
    ];
    return { cur, prev, a, compare, rows, sc };
  }, [ds, range, metric]);

  const hist = useMemo(() => (ds.length ? monthly(ds).map((b) => ({ label: b.label, revenue: b.revenue, customers: b.active })) : []), [ds]);
  const yoy = useMemo(() => {
    if (!ds.length) return [];
    const mm = monthly(ds).slice(-13, -1);
    const pm = monthly(ds).slice(-25, -13);
    return mm.map((b, i) => ({ label: b.label.split(" ")[0], "This year": b.revenue, "Last year": pm[i]?.revenue ?? 0 }));
  }, [ds]);
  const segData = useMemo(() => {
    if (!view) return { data: [], series: [], rows: [] as { name: string; value: number; share: number; growth: number; color: string }[] };
    const keys = seg === "channel" ? [...CHANNELS] : [...REGIONS];
    const colors = seg === "channel" ? CHANNELS.map(channelColor) : ["#e4e4e7", "#a1a1aa", "#71717a", "#52525b", "#3f3f46"];
    const prev = bucketize(slice(ds, range).prev);
    const data = view.a.map((b) => ({ label: b.label, ...(seg === "channel" ? b.ch : b.rg) }));
    const total = keys.reduce((s, k) => s + view.a.reduce((x, b) => x + ((seg === "channel" ? b.ch : b.rg) as Record<string, number>)[k], 0), 0);
    const rows = keys.map((k, i) => {
      const v = view.a.reduce((x, b) => x + ((seg === "channel" ? b.ch : b.rg) as Record<string, number>)[k], 0);
      const pv = prev.reduce((x, b) => x + ((seg === "channel" ? b.ch : b.rg) as Record<string, number>)[k], 0);
      return { name: k, value: v, share: (v / total) * 100, growth: pctChange(v, pv), color: colors[i] };
    });
    return { data, series: keys.map((k, i) => ({ key: k, name: k, color: colors[i] })), rows };
  }, [view, seg, ds, range]);

  const toggle = (k: string) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]));

  const exportRows = () => view ? view.a.map((b) => ({ period: b.date, revenue: b.revenue, new_customers: b.newCustomers, churned: b.churned, active_customers: b.active, visitors: b.visitors, ...Object.fromEntries(CHANNELS.map((c) => [`rev_${c.toLowerCase().replace("-", "_")}`, b.ch[c]])) })) : [];
  const label = RANGES.find((r) => r.key === range)!.label;

  const saveSnapshot = () => {
    if (!view || !user) return;
    const blocks: Block[] = [
      { type: "text", text: `Snapshot of performance for **${label}** compared with the previous period of equal length.` },
      { type: "table", title: "KPI comparison", columns: ["Metric", "Current", "Previous", "Change"], rows: view.rows.map((r) => [r.k, r.f(r.c), r.f(r.p), `${pctChange(r.c, r.p) >= 0 ? "+" : "−"}${Math.abs(pctChange(r.c, r.p)).toFixed(1)}%`]) },
      { type: "chart", title: `${m.label} — current vs previous`, kind: "line", money: m.money, data: view.compare, series: [{ key: "current", name: "Current", color: "#ededee" }, { key: "previous", name: "Previous", color: "#7f8590" }] },
    ];
    const r: Report = { id: uid("rpt"), kind: "snapshot", title: `Analytics snapshot · ${label}`, createdAt: new Date().toISOString(), range, blocks };
    reports.update((l) => [r, ...l].slice(0, 30));
    void logActivity(user.id, `Saved analytics snapshot (${label})`);
    toast("Snapshot saved", { body: "Find it in AI Intelligence → Reports." });
  };

  return (
    <div>
      <PageHeader title="Analytics" subtitle="Compare periods, segment performance and explore your full history."
        actions={<>
          <Select className="w-40" value={range} onChange={(v) => setRange(v as RangeKey)} options={RANGES.filter((r) => r.key !== "7d").map((r) => ({ value: r.key, label: `Last ${r.label}` }))} />
          <Select className="w-48" value={metric} onChange={(v) => setMetric(v as Metric)} options={METRICS.map((x) => ({ value: x.value, label: x.label }))} />
        </>} />

      <div className="space-y-4">
        <Section title="Performance comparison" sub={`${m.label}, last ${label} versus the previous period`}>
          {!view ? <Skeleton className="h-72" /> : (
            <>
              <div className="mb-3 flex gap-5 text-xs text-fg-dim"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#ededee]" />Current</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#7f8590]" />Previous</span></div>
              <LinesChart data={view.compare} money={m.money} height={280} dashed={["previous"]} series={[{ key: "current", name: "Current", color: "#ededee" }, { key: "previous", name: "Previous", color: "#7f8590" }]} />
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[13px]">
                  <thead><tr className="border-b border-white/[0.07] text-fg-mute"><th className="py-2.5 pr-4 font-medium">Metric</th><th className="px-4 py-2.5 text-right font-medium">Current</th><th className="px-4 py-2.5 text-right font-medium">Previous</th><th className="py-2.5 pl-4 text-right font-medium">Change</th></tr></thead>
                  <tbody>{view.rows.map((r) => (
                    <tr key={r.k} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 text-fg">{r.k}</td><td className="tabular px-4 py-3 text-right">{r.f(r.c)}</td><td className="tabular px-4 py-3 text-right text-fg-mute">{r.f(r.p)}</td>
                      <td className="py-3 pl-4 text-right"><Delta value={pctChange(r.c, r.p)} invert={r.inv} /></td>
                    </tr>))}</tbody>
                </table>
              </div>
            </>)}
        </Section>

        <Section title="Segments" sub="Where revenue comes from, and how each segment is trending."
          actions={<Segmented id="seg" value={seg} onChange={(v) => { setSeg(v); setHidden([]); }} options={[{ value: "channel", label: "Channel" }, { value: "region", label: "Region" }]} />}>
          {!view ? <Skeleton className="h-72" /> : (
            <>
              <Legend series={segData.series} hidden={hidden} onToggle={toggle} className="mb-3" />
              <BarsChart stacked money height={280} data={segData.data} series={segData.series.filter((s) => !hidden.includes(s.key))} />
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-[13px]">
                  <thead><tr className="border-b border-white/[0.07] text-fg-mute"><th className="py-2.5 font-medium">{seg === "channel" ? "Channel" : "Region"}</th><th className="px-4 py-2.5 text-right font-medium">Revenue</th><th className="px-4 py-2.5 text-right font-medium">Share</th><th className="py-2.5 text-right font-medium">Growth</th></tr></thead>
                  <tbody>{segData.rows.map((r) => (
                    <tr key={r.name} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02]">
                      <td className="py-3"><span className="flex items-center gap-2 text-fg"><i className="h-2 w-2 rounded-full" style={{ background: r.color }} />{r.name}</span></td>
                      <td className="tabular px-4 py-3 text-right">{fmtMoney(r.value)}</td><td className="tabular px-4 py-3 text-right text-fg-mute">{fmtPct(r.share)}</td><td className="py-3 text-right"><Delta value={r.growth} /></td>
                    </tr>))}</tbody>
                </table>
              </div>
            </>)}
        </Section>

        <div className="grid gap-4 xl:grid-cols-2">
          <Section title="Historical revenue" sub="24 months. Drag the handles below to zoom.">
            {!hist.length ? <Skeleton className="h-72" /> : <AreaSeriesChart brush money height={300} data={hist} series={[{ key: "revenue", name: "Monthly revenue", color: "#ededee" }]} />}
          </Section>
          <Section title="Year over year" sub="Monthly revenue, trailing 12 months vs the 12 before.">
            {!yoy.length ? <Skeleton className="h-72" /> : (
              <>
                <Legend series={[{ key: "This year", name: "This year", color: "#338ced" }, { key: "Last year", name: "Last year", color: "#7f8590" }]} className="mb-3" />
                <BarsChart money height={300} data={yoy} series={[{ key: "Last year", name: "Last year", color: "#7f8590" }, { key: "This year", name: "This year", color: "#338ced" }]} />
              </>)}
          </Section>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <Section title="Cohort retention" sub="Share of each monthly cohort still active, by months since signup."><Heatmap /></Section>
          <Section title="Conversion funnel" sub={`Visitor to paying customer, last ${label}.`}>
            {!view ? <Skeleton className="h-64" /> : (
              <ul className="space-y-4">{funnel(view.cur).map((s, i) => (
                <li key={s.name}>
                  <div className="mb-1.5 flex items-baseline justify-between text-[13px]"><span className="text-fg-dim">{s.name}</span><span className="tabular"><span className="font-medium">{fmtNum(s.value)}</span>{i > 0 && <span className="ml-2 text-xs text-fg-mute">{fmtPct(s.rate)} · {fmtPct(s.overall, 2)} overall</span>}</span></div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]"><motion.div className="h-full rounded-full" style={{ background: SERIES_COLORS[0] }} initial={{ width: 0 }} whileInView={{ width: `${Math.max(2, s.overall)}%` }} viewport={{ once: true }} transition={{ duration: 1, delay: i * 0.08 }} /></div>
                </li>))}</ul>)}
          </Section>
        </div>

        <Section title="Export & reports" sub="Take this view with you — or save it to your report library.">
          <div className="no-print flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!view} onClick={() => { exportCSV(`nexora-${range}`, exportRows()); toast("CSV exported"); }}><Download className="h-4 w-4" />Export CSV</Button>
            <Button variant="secondary" disabled={!view} onClick={() => { exportJSON(`nexora-${range}`, { range, generatedAt: new Date().toISOString(), rows: exportRows() }); toast("JSON exported"); }}><Download className="h-4 w-4" />Export JSON</Button>
            <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" />Print / save as PDF</Button>
            <Button disabled={!view} onClick={saveSnapshot}><BookmarkPlus className="h-4 w-4" />Save snapshot</Button>
          </div>
        </Section>
      </div>
    </div>
  );
}
