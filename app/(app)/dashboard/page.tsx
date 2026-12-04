"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Check, CircleDollarSign, EyeOff, Info, LayoutGrid, Maximize2, Plus, RotateCcw, Sparkles, TrendingUp, UserMinus, Activity as ActivityIcon, Handshake, Pencil, X } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { AreaSeriesChart, BarsChart, Donut, LinesChart, Sparkline } from "@/components/charts";
import { Delta } from "@/components/ai-blocks";
import { Badge, Button, EmptyState, ErrorState, Segmented, Skeleton, Switch, useMounted } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useDoc } from "@/lib/use-doc";
import { getStore } from "@/lib/db";
import { generateInsights } from "@/lib/ai";
import { logActivity, type Activity } from "@/lib/activity";
import {
  CHANNELS, RANGES, SERIES_COLORS, bucketize, channelTotals, funnel, getDataset, makeEvent, pctChange, regionTotals, seedFeed, slice, summarize,
  type FeedEvent, type RangeKey,
} from "@/lib/data";
import { cn, fmtMoney, fmtNum, fmtPct, timeAgo } from "@/lib/utils";
import { useToast } from "@/components/toast";

type WidgetId = "kpis" | "revenue" | "insights" | "channels" | "regions" | "goal" | "funnel" | "activity";
type Size = "sm" | "md" | "lg" | "xl";
interface WidgetState { id: WidgetId; size: Size; hidden: boolean }
interface DashDoc { range: RangeKey; live: boolean; widgets: WidgetState[]; target: number; dismissed: string[] }

const TITLES: Record<WidgetId, string> = { kpis: "Key metrics", revenue: "Performance", insights: "AI insights", channels: "Revenue by channel", regions: "Revenue by region", goal: "Quarterly target", funnel: "Acquisition funnel", activity: "Recent activity" };
const DEFAULT: DashDoc = {
  range: "30d", live: true, target: 6_000_000, dismissed: [],
  widgets: [
    { id: "kpis", size: "xl", hidden: false }, { id: "revenue", size: "lg", hidden: false }, { id: "insights", size: "sm", hidden: false },
    { id: "channels", size: "sm", hidden: false }, { id: "regions", size: "sm", hidden: false }, { id: "goal", size: "sm", hidden: false },
    { id: "funnel", size: "md", hidden: false }, { id: "activity", size: "md", hidden: false },
  ],
};
const SPAN: Record<Size, string> = { sm: "md:col-span-1 lg:col-span-4", md: "md:col-span-1 lg:col-span-6", lg: "md:col-span-2 lg:col-span-8", xl: "md:col-span-2 lg:col-span-12" };
const NEXT_SIZE: Record<Size, Size> = { sm: "md", md: "lg", lg: "xl", xl: "sm" };

/* ---------- live ticker ---------- */
function useLive(enabled: boolean) {
  const [extra, setExtra] = useState(0);
  const [events, setEvents] = useState<FeedEvent[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let n = 0;
    const t = setInterval(() => {
      n++;
      setExtra((e) => e + Math.round(300 + Math.random() * 2600));
      if (n % 3 === 0) setEvents((ev) => [makeEvent(Math.floor(Math.random() * 1e6)), ...ev].slice(0, 12));
    }, 2600);
    return () => clearInterval(t);
  }, [enabled]);
  return { extra, events };
}

/* ---------- widget frame ---------- */
function Frame({ w, edit, index, count, onChange, onMove, children, actions }: {
  w: WidgetState; edit: boolean; index: number; count: number; onChange: (p: Partial<WidgetState>) => void; onMove: (d: -1 | 1) => void; children: React.ReactNode; actions?: React.ReactNode;
}) {
  return (
    <motion.section layout="position" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ type: "spring", stiffness: 340, damping: 34 }}
      className={cn("surface relative min-w-0 p-5", SPAN[w.size], edit && "ring-1 ring-white/25")} aria-label={TITLES[w.id]}>
      <div className="mb-4 flex min-h-[28px] items-center justify-between gap-3">
        <h3 className="text-[13.5px] font-medium text-fg-dim">{TITLES[w.id]}</h3>
        {edit ? (
          <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/40 p-0.5">
            {[
              { i: ArrowUp, l: "Move up", on: () => onMove(-1), off: index === 0 }, { i: ArrowDown, l: "Move down", on: () => onMove(1), off: index === count - 1 },
              { i: Maximize2, l: `Resize (${w.size.toUpperCase()})`, on: () => onChange({ size: NEXT_SIZE[w.size] }) }, { i: EyeOff, l: "Hide widget", on: () => onChange({ hidden: true }) },
            ].map((b) => <button key={b.l} title={b.l} aria-label={b.l} disabled={b.off} onClick={b.on} className="grid h-7 w-7 place-items-center rounded-md text-fg-dim transition hover:bg-white/10 hover:text-fg disabled:opacity-30"><b.i className="h-3.5 w-3.5" /></button>)}
          </div>
        ) : actions}
      </div>
      {children}
    </motion.section>
  );
}

/* ---------- KPI strip ---------- */
function Kpis({ ds, range, extra }: { ds: ReturnType<typeof getDataset>; range: RangeKey; extra: number }) {
  const { cur, prev } = slice(ds, range);
  const s = summarize(cur, ds), p = summarize(prev, ds);
  const spark = (f: (d: (typeof ds)[number]) => number) => cur.slice(-30).map(f);
  const items = [
    { l: "Revenue", v: fmtMoney(s.revenue + extra), d: pctChange(s.revenue + extra, p.revenue), sp: spark((d) => d.revenue) },
    { l: "MRR", v: fmtMoney(s.mrr), d: pctChange(s.mrr, p.mrr), sp: spark((d) => d.revenue) },
    { l: "Active customers", v: fmtNum(s.active), d: pctChange(s.active, p.active), sp: spark((d) => d.active) },
    { l: "Monthly churn", v: fmtPct(s.churnRate, 2), d: pctChange(s.churnRate, p.churnRate), inv: true, sp: spark((d) => d.churned) },
    { l: "ARPU", v: fmtMoney(s.arpu), d: pctChange(s.arpu, p.arpu), sp: spark((d) => d.revenue / Math.max(1, d.active)) },
    { l: "Net revenue retention", v: fmtPct(s.nrr), d: s.nrr - p.nrr, sp: spark((d) => d.newCustomers - d.churned) },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {items.map((k) => {
        const good = k.inv ? k.d <= 0 : k.d >= 0;
        return (
          <div key={k.l} className="group rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 transition-colors hover:border-white/15 hover:bg-white/[0.04]">
            <p className="text-xs text-fg-mute">{k.l}</p>
            <p className="tabular mt-1.5 text-[22px] font-medium tracking-tight">{k.v}</p>
            <div className="mt-1 flex items-center justify-between"><Delta value={k.d} invert={k.inv} /><span className="text-[11px] text-fg-faint">vs prev</span></div>
            <div className="mt-2"><Sparkline values={k.sp} positive={good} /></div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- performance chart ---------- */
function Performance({ ds, range, extra, live }: { ds: ReturnType<typeof getDataset>; range: RangeKey; extra: number; live: boolean }) {
  const [metric, setMetric] = useState<"revenue" | "newCustomers" | "active">("revenue");
  const [compare, setCompare] = useState(false);
  const { cur, prev } = slice(ds, range);
  const a = bucketize(cur), b = bucketize(prev, a.length ? undefined : "day");
  const val = (x: (typeof a)[number], i: number) => (metric === "revenue" && i === a.length - 1 ? x.revenue + extra : x[metric]);
  const data = a.map((x, i) => ({ label: x.label, current: val(x, i), previous: b[i] ? b[i][metric] : null }));
  const total = cur.reduce((acc, d) => acc + (metric === "active" ? 0 : d[metric]), 0) + (metric === "revenue" ? extra : 0);
  const money = metric === "revenue";
  const headline = metric === "active" ? fmtNum(cur[cur.length - 1].active) : money ? fmtMoney(total) : fmtNum(total);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3"><p className="tabular text-3xl font-medium tracking-tight">{headline}</p>{live && <Badge tone="pos"><i className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-pos" />Live</Badge>}</div>
          <p className="mt-1 text-xs text-fg-mute">{RANGES.find((r) => r.key === range)?.label} · {compare ? "compared with previous period" : "current period"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented id="metric" value={metric} onChange={setMetric} options={[{ value: "revenue", label: "Revenue" }, { value: "newCustomers", label: "New" }, { value: "active", label: "Customers" }]} />
          <button onClick={() => setCompare((c) => !c)} aria-pressed={compare} className={cn("rounded-lg border px-3 py-1.5 text-[13px] transition", compare ? "border-white/40 bg-white/10 text-fg" : "border-white/10 text-fg-dim hover:border-white/25")}>Compare</button>
        </div>
      </div>
      {compare
        ? <LinesChart height={300} money={money} data={data} dashed={["previous"]} series={[{ key: "current", name: "Current", color: "#ededee" }, { key: "previous", name: "Previous", color: "#7f8590" }]} />
        : <AreaSeriesChart height={300} money={money} data={data} series={[{ key: "current", name: metric === "revenue" ? "Revenue" : metric === "active" ? "Customers" : "New customers", color: "#ededee" }]} />}
      {compare && <div className="mt-3 flex gap-5 text-xs text-fg-dim"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#ededee]" />Current</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#7f8590]" />Previous</span></div>}
    </>
  );
}

/* ---------- insights ---------- */
function Insights({ ds, range, dismissed, onDismiss }: { ds: ReturnType<typeof getDataset>; range: RangeKey; dismissed: string[]; onDismiss: (id: string) => void }) {
  const router = useRouter();
  const list = useMemo(() => generateInsights(ds, range).filter((i) => !dismissed.includes(i.id)), [ds, range, dismissed]);
  const icon = { positive: TrendingUp, warning: AlertTriangle, info: Info };
  const tone = { positive: "text-pos", warning: "text-warn", info: "text-fg-dim" };
  if (!list.length) return <EmptyState icon={<Sparkles className="h-5 w-5" />} title="You're all caught up" body="New insights will appear here as your data changes." />;
  return (
    <ul className="space-y-2.5">
      <AnimatePresence initial={false}>
        {list.map((i) => { const I = icon[i.tone]; return (
          <motion.li key={i.id} layout exit={{ opacity: 0, height: 0, marginTop: 0 }} className="group rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <div className="flex items-start gap-3">
              <I className={cn("mt-0.5 h-4 w-4 shrink-0", tone[i.tone])} />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium">{i.title}</p><p className="mt-1 text-[12.5px] leading-relaxed text-fg-mute">{i.body}</p>
                <button onClick={() => router.push(`/intelligence?q=${encodeURIComponent(i.prompt)}`)} className="mt-2 inline-flex items-center gap-1 text-xs text-fg-dim transition hover:text-fg">Investigate <ArrowRight className="h-3 w-3" /></button>
              </div>
              <button onClick={() => onDismiss(i.id)} aria-label="Dismiss insight" className="text-fg-faint opacity-0 transition hover:text-fg group-hover:opacity-100 focus:opacity-100"><X className="h-3.5 w-3.5" /></button>
            </div>
          </motion.li>); })}
      </AnimatePresence>
    </ul>
  );
}

/* ---------- goal ring ---------- */
function Goal({ ds, target, onTarget }: { ds: ReturnType<typeof getDataset>; target: number; onTarget: (n: number) => void }) {
  const toast = useToast();
  const now = new Date(); const qStart = Date.UTC(now.getUTCFullYear(), Math.floor(now.getUTCMonth() / 3) * 3, 1);
  const qtd = ds.filter((d) => d.t >= qStart).reduce((a, d) => a + d.revenue, 0);
  const pct = Math.min(100, (qtd / target) * 100);
  const [edit, setEdit] = useState(false); const [val, setVal] = useState(String(target)); const [err, setErr] = useState("");
  const dayInQ = Math.max(1, Math.round((Date.now() - qStart) / 86400000)); const qLen = 91;
  const projected = (qtd / dayInQ) * qLen;
  const R = 54, C = 2 * Math.PI * R;
  const save = () => { const n = Number(val.replace(/[, $]/g, "")); if (!Number.isFinite(n) || n < 100000 || n > 1e10) { setErr("Enter a target between $100K and $10B."); return; } onTarget(Math.round(n)); setEdit(false); setErr(""); toast("Target updated"); };
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-36 w-36">
        <svg viewBox="0 0 128 128" className="-rotate-90"><circle cx="64" cy="64" r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="9" />
          <motion.circle cx="64" cy="64" r={R} fill="none" stroke="#ededee" strokeWidth="9" strokeLinecap="round" strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - pct / 100) }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} /></svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="tabular text-2xl font-medium">{pct.toFixed(0)}%</span><span className="text-[11px] text-fg-mute">of target</span></div>
      </div>
      <p className="mt-4 text-sm"><span className="tabular font-medium">{fmtMoney(qtd)}</span> <span className="text-fg-mute">of {fmtMoney(target)}</span></p>
      <p className="mt-1 text-xs text-fg-mute">Projected finish <span className={projected >= target ? "text-pos" : "text-warn"}>{fmtMoney(projected)}</span></p>
      {edit ? (
        <div className="mt-4 w-full"><div className="flex gap-2"><input value={val} onChange={(e) => { setVal(e.target.value); setErr(""); }} aria-label="Quarterly target" className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 text-sm outline-none focus:border-white/40" onKeyDown={(e) => e.key === "Enter" && save()} autoFocus /><Button size="sm" onClick={save}><Check className="h-3.5 w-3.5" /></Button></div>{err && <p className="mt-1.5 text-xs text-neg">{err}</p>}</div>
      ) : <Button variant="ghost" size="sm" className="mt-3" onClick={() => { setVal(String(target)); setEdit(true); }}><Pencil className="h-3 w-3" />Edit target</Button>}
    </div>
  );
}

/* ---------- funnel ---------- */
function Funnel({ ds, range }: { ds: ReturnType<typeof getDataset>; range: RangeKey }) {
  const f = funnel(slice(ds, range).cur);
  return (
    <ul className="space-y-3">
      {f.map((s, i) => (
        <li key={s.name}>
          <div className="mb-1.5 flex items-baseline justify-between text-[13px]"><span className="text-fg-dim">{s.name}</span><span className="tabular"><span className="font-medium">{fmtNum(s.value)}</span>{i > 0 && <span className="ml-2 text-xs text-fg-mute">{fmtPct(s.rate)}</span>}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]"><motion.div className="h-full rounded-full bg-white/80" initial={{ width: 0 }} animate={{ width: `${Math.max(2, s.overall)}%` }} transition={{ duration: 1, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }} /></div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- activity ---------- */
const KIND_ICON = { deal: Handshake, payment: CircleDollarSign, churn: UserMinus, anomaly: ActivityIcon, milestone: Sparkles, user: Check } as const;
function ActivityFeed({ live, userItems }: { live: FeedEvent[]; userItems: Activity[] }) {
  const base = useMemo(() => seedFeed(9), []);
  const all: (FeedEvent | Activity)[] = [...live, ...userItems.map((u) => u as Activity), ...base].sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 9);
  return (
    <ul className="divide-y divide-white/[0.05]">
      <AnimatePresence initial={false}>
        {all.map((e) => { const I = KIND_ICON[e.kind]; const amt = "amount" in e ? e.amount : undefined; return (
          <motion.li key={e.id} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 py-2.5">
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03]", e.kind === "churn" ? "text-neg" : e.kind === "anomaly" ? "text-warn" : "text-fg-dim")}><I className="h-3.5 w-3.5" /></span>
            <div className="min-w-0 flex-1"><p className="truncate text-[13px] text-fg-dim">{e.text}</p><p className="text-[11px] text-fg-faint">{timeAgo(e.at)}</p></div>
            {amt !== undefined && <span className={cn("tabular text-[13px] font-medium", amt < 0 ? "text-neg" : "text-fg")}>{amt < 0 ? "−" : "+"}{fmtMoney(Math.abs(amt))}</span>}
          </motion.li>); })}
      </AnimatePresence>
    </ul>
  );
}

/* ---------- page ---------- */
export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const mounted = useMounted();
  const { value: doc, update, loading, error } = useDoc<DashDoc>("dashboard", DEFAULT);
  const [edit, setEdit] = useState(false);
  const [userItems, setUserItems] = useState<Activity[]>([]);
  const ds = useMemo(() => (mounted ? getDataset() : []), [mounted]);
  const { extra, events } = useLive(doc.live && !loading);

  useEffect(() => {
    if (!user) return;
    const load = () => getStore(user.id).get<Activity[]>("activity", []).then(setUserItems).catch(() => undefined);
    load(); window.addEventListener("nexora:activity", load);
    return () => window.removeEventListener("nexora:activity", load);
  }, [user]);

  // widgets added in later versions of the app are merged in
  const widgets = useMemo(() => { const ids = new Set(doc.widgets.map((w) => w.id)); return [...doc.widgets, ...DEFAULT.widgets.filter((w) => !ids.has(w.id))]; }, [doc.widgets]);
  const visible = widgets.filter((w) => !w.hidden);
  const hidden = widgets.filter((w) => w.hidden);
  const setW = (id: WidgetId, p: Partial<WidgetState>) => update((d) => ({ ...d, widgets: widgets.map((w) => (w.id === id ? { ...w, ...p } : w)) }));
  const move = (id: WidgetId, dir: -1 | 1) => update((d) => {
    const arr = [...widgets]; const vis = arr.filter((w) => !w.hidden);
    const i = vis.findIndex((w) => w.id === id), j = i + dir; if (j < 0 || j >= vis.length) return d;
    const ai = arr.indexOf(vis[i]), aj = arr.indexOf(vis[j]); [arr[ai], arr[aj]] = [arr[aj], arr[ai]];
    return { ...d, widgets: arr };
  });

  const body = (w: WidgetState) => {
    if (!ds.length) return <Skeleton className="h-48" />;
    switch (w.id) {
      case "kpis": return <Kpis ds={ds} range={doc.range} extra={extra} />;
      case "revenue": return <Performance ds={ds} range={doc.range} extra={extra} live={doc.live} />;
      case "insights": return <Insights ds={ds} range={doc.range} dismissed={doc.dismissed} onDismiss={(id) => update((d) => ({ ...d, dismissed: [...d.dismissed, id] }))} />;
      case "channels": { const t = channelTotals(slice(ds, doc.range).cur); const tot = t.reduce((a, x) => a + x.value, 0);
        return <><Donut data={t} colors={SERIES_COLORS} centerLabel="Total" centerValue={fmtMoney(tot)} /><ul className="mt-5 space-y-2">{t.map((c, i) => <li key={c.name} className="flex items-center justify-between text-[13px]"><span className="flex items-center gap-2 text-fg-dim"><i className="h-2 w-2 rounded-full" style={{ background: SERIES_COLORS[i] }} />{c.name}</span><span className="tabular"><span className="font-medium">{fmtMoney(c.value)}</span> <span className="text-fg-mute">{fmtPct((c.value / tot) * 100, 0)}</span></span></li>)}</ul></>; }
      case "regions": return <BarsChart horizontal money height={240} data={regionTotals(slice(ds, doc.range).cur).map((r) => ({ label: r.name, revenue: r.value }))} series={[{ key: "revenue", name: "Revenue", color: "#d4d4d8" }]} />;
      case "goal": return <Goal ds={ds} target={doc.target} onTarget={(n) => { update((d) => ({ ...d, target: n })); if (user) void logActivity(user.id, `Updated quarterly target to ${fmtMoney(n)}`); }} />;
      case "funnel": return <Funnel ds={ds} range={doc.range} />;
      case "activity": return <ActivityFeed live={events} userItems={userItems} />;
    }
  };

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Your business at a glance — updated continuously."
        actions={<>
          <Segmented id="range" value={doc.range} onChange={(r) => update((d) => ({ ...d, range: r }))} options={RANGES.filter((r) => r.key !== "24m").map((r) => ({ value: r.key, label: r.label }))} />
          <Button variant={edit ? "primary" : "secondary"} onClick={() => { setEdit((e) => !e); if (edit) toast("Layout saved"); }}>{edit ? <Check className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}{edit ? "Done" : "Customize"}</Button>
        </>} />

      {error && <div className="mb-5"><ErrorState message={`Couldn't sync your layout: ${error}`} /></div>}

      <AnimatePresence>
        {edit && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-5 overflow-hidden">
            <div className="surface flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0"><p className="text-sm font-medium">Customize widgets</p><p className="mt-1 text-[13px] text-fg-mute">Reorder, resize or hide widgets. Changes are saved to your workspace automatically.</p></div>
              <div className="flex flex-wrap items-center gap-2">
                {hidden.length === 0 && <span className="text-[13px] text-fg-mute">All widgets are visible.</span>}
                {hidden.map((w) => <button key={w.id} onClick={() => setW(w.id, { hidden: false })} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[13px] text-fg-dim transition hover:border-white/35 hover:text-fg"><Plus className="h-3 w-3" />{TITLES[w.id]}</button>)}
                <Button variant="ghost" size="sm" onClick={() => { update((d) => ({ ...d, widgets: DEFAULT.widgets, dismissed: [] })); toast("Layout reset"); }}><RotateCcw className="h-3.5 w-3.5" />Reset</Button>
                <div className="w-44"><Switch checked={doc.live} onChange={(v) => update((d) => ({ ...d, live: v }))} label="Live data" /></div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-12"><Skeleton className="h-44 lg:col-span-12" /><Skeleton className="h-96 lg:col-span-8" /><Skeleton className="h-96 lg:col-span-4" /></div>
      ) : visible.length === 0 ? (
        <EmptyState icon={<LayoutGrid className="h-5 w-5" />} title="Your dashboard is empty" body="Add widgets to build the view that matters to your team." action={<Button onClick={() => { update((d) => ({ ...d, widgets: DEFAULT.widgets })); }}>Restore default layout</Button>} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
          <AnimatePresence initial={false}>
            {visible.map((w, i) => (
              <Frame key={w.id} w={w} edit={edit} index={i} count={visible.length} onChange={(p) => setW(w.id, p)} onMove={(d) => move(w.id, d)}
                actions={w.id === "insights" ? <Badge><Sparkles className="h-3 w-3" />AI</Badge> : w.id === "activity" && doc.live ? <Badge tone="pos"><i className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-pos" />Live</Badge> : undefined}>
                {body(w)}
              </Frame>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
