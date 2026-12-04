"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Brain, LayoutDashboard, Sparkles } from "lucide-react";
import { AreaSeriesChart, ForecastChart } from "@/components/charts";
import { Segmented, Skeleton, useMounted } from "@/components/ui";
import { Delta } from "@/components/ai-blocks";
import { LogoMark } from "@/components/logo";
import { bucketize, forecastRevenue, getDataset, pctChange, slice, summarize, channelTotals, CHANNELS, channelColor } from "@/lib/data";
import { answer } from "@/lib/ai";
import { fmtMoney, fmtNum } from "@/lib/utils";

type Tab = "revenue" | "customers" | "forecast";

export function ProductPreview() {
  const mounted = useMounted();
  const [tab, setTab] = useState<Tab>("revenue");
  const ds = useMemo(() => (mounted ? getDataset() : []), [mounted]);
  const k = useMemo(() => {
    if (!ds.length) return null;
    const { cur, prev } = slice(ds, "90d");
    const s = summarize(cur, ds), p = summarize(prev, ds);
    return { s, p, cur, series: bucketize(cur, "week") };
  }, [ds]);
  const insight = useMemo(() => (ds.length ? answer("which channels are growing fastest", ds) : null), [ds]);
  const [typed, setTyped] = useState(0);
  const text = insight && insight.blocks[0].type === "text" ? insight.blocks[0].text.replace(/\*\*/g, "") : "";
  useEffect(() => {
    if (!text) return;
    setTyped(0);
    const t = setInterval(() => setTyped((n) => (n >= text.length ? n : n + 2)), 22);
    return () => clearInterval(t);
  }, [text]);

  const fc = useMemo(() => (ds.length ? forecastRevenue(ds, 3) : null), [ds]);

  return (
    <div className="surface-solid overflow-hidden rounded-2xl border-white/[0.12] shadow-[0_40px_120px_-30px_rgba(255,255,255,0.16),0_0_0_1px_rgba(255,255,255,0.04)] sm:rounded-3xl" style={{ background: "linear-gradient(180deg,#101013,#09090b)" }}>
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
        <span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-white/15" /><i className="h-2.5 w-2.5 rounded-full bg-white/15" /><i className="h-2.5 w-2.5 rounded-full bg-white/15" /></span>
        <div className="mx-auto hidden rounded-md border border-white/[0.06] bg-white/[0.03] px-16 py-1 font-mono text-[11px] text-fg-mute sm:block">app.nexora.com/dashboard</div>
        <span className="ml-auto flex items-center gap-1.5 font-mono text-[10.5px] text-fg-mute"><i className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-pos" />LIVE</span>
      </div>

      <div className="grid md:grid-cols-[190px_1fr]">
        <aside className="hidden border-r border-white/[0.06] p-4 md:block">
          <div className="mb-6 flex items-center gap-2"><LogoMark className="h-6 w-6" /><span className="text-[11px] font-medium tracking-[0.2em]">NEXORA</span></div>
          {[[LayoutDashboard, "Dashboard", true], [Brain, "Intelligence", false], [BarChart3, "Analytics", false]].map(([I, l, on]) => {
            const Icon = I as typeof Brain;
            return <div key={l as string} className={`mb-1 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] ${on ? "bg-white/[0.07] text-fg" : "text-fg-mute"}`}><Icon className="h-3.5 w-3.5" />{l as string}</div>;
          })}
          <div className="mt-8 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
            <p className="eyebrow mb-2 flex items-center gap-1.5"><Sparkles className="h-3 w-3" />Insight</p>
            <p className="text-[11.5px] leading-relaxed text-fg-dim">{text ? text.slice(0, typed) : <Skeleton className="h-16" />}<span className="ml-0.5 inline-block h-3 w-px animate-pulse bg-fg align-middle" /></p>
          </div>
        </aside>

        <div className="min-w-0 p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(k
              ? [
                  { l: "Revenue · 90d", v: fmtMoney(k.s.revenue), d: pctChange(k.s.revenue, k.p.revenue) },
                  { l: "MRR", v: fmtMoney(k.s.mrr), d: pctChange(k.s.mrr, k.p.mrr) },
                  { l: "Customers", v: fmtNum(k.s.active), d: pctChange(k.s.active, k.p.active) },
                  { l: "Churn", v: `${k.s.churnRate.toFixed(2)}%`, d: pctChange(k.s.churnRate, k.p.churnRate), inv: true },
                ]
              : Array.from({ length: 4 }, () => null)
            ).map((m, i) => (
              <div key={i} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                {m ? (<><p className="text-[11px] text-fg-mute">{m.l}</p><p className="tabular mt-1 text-xl font-medium tracking-tight">{m.v}</p><Delta value={m.d} invert={"inv" in m} /></>) : <Skeleton className="h-[62px]" />}
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium">{tab === "revenue" ? "Revenue by channel" : tab === "customers" ? "Active customers" : "Revenue forecast"}</p>
                <p className="text-[11px] text-fg-mute">{tab === "forecast" ? "Trailing 12 months + 3-month projection" : "Last 90 days, weekly"}</p>
              </div>
              <Segmented id="pp" value={tab} onChange={setTab} options={[{ value: "revenue", label: "Revenue" }, { value: "customers", label: "Customers" }, { value: "forecast", label: "Forecast" }]} />
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
                {tab === "revenue" && k && <AreaSeriesChart height={250} money stacked data={k.series.map((b) => ({ label: b.label, ...b.ch }))} series={CHANNELS.map((c) => ({ key: c, name: c, color: channelColor(c) }))} />}
                {tab === "customers" && k && <AreaSeriesChart height={250} data={k.series.map((b) => ({ label: b.label, active: b.active }))} series={[{ key: "active", name: "Active customers", color: "#ededee" }]} />}
                {tab === "forecast" && fc && <ForecastChart height={250} data={fc.points.map((x) => ({ label: x.label, actual: x.actual ?? null, forecast: x.forecast, lo: x.lo, hi: x.hi }))} />}
                {!k && <Skeleton className="h-[250px]" />}
              </motion.div>
            </AnimatePresence>
            {tab === "revenue" && k && (
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                {channelTotals(k.cur).map((c, i) => <span key={c.name} className="flex items-center gap-1.5 text-xs text-fg-dim"><i className="h-2 w-2 rounded-full" style={{ background: channelColor(CHANNELS[i]) }} />{c.name} <span className="tabular text-fg-mute">{fmtMoney(c.value)}</span></span>)}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
