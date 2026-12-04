"use client";

import { useId, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis, Brush, ReferenceLine,
} from "recharts";
import { cn, fmtMoney, fmtNum } from "@/lib/utils";
import { useMounted } from "@/components/ui";
import type { Block } from "@/lib/ai";

export interface SeriesDef { key: string; name: string; color: string }
type Row = Record<string, string | number | null>;

const AXIS = { fill: "#6b6b73", fontSize: 11 };

/* ---------- Tooltip ---------- */
interface TipProps { active?: boolean; payload?: { name?: string; dataKey?: string | number; value?: number | string | (number | string)[]; color?: string; stroke?: string; fill?: string }[]; label?: string | number; money?: boolean; hide?: string[] }
export function ChartTip({ active, payload, label, money, hide = [] }: TipProps) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value != null && !hide.includes(String(p.dataKey)) && !Array.isArray(p.value));
  if (!rows.length) return null;
  return (
    <div className="glass min-w-[148px] rounded-xl px-3 py-2.5 shadow-lift" style={{ background: "rgba(10,10,13,0.92)" }}>
      <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-mute">{label}</p>
      <div className="space-y-1">
        {rows.map((p) => (
          <div key={String(p.dataKey)} className="flex items-center justify-between gap-5 text-xs">
            <span className="flex items-center gap-1.5 text-fg-dim"><i className="h-2 w-2 rounded-full" style={{ background: p.color ?? p.stroke ?? p.fill }} />{p.name}</span>
            <span className="tabular font-medium text-fg">{money ? fmtMoney(Number(p.value), false) : fmtNum(Number(p.value))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const yFmt = (money?: boolean) => (v: number) => (money ? fmtMoney(v) : fmtNum(v, true));

/* ---------- Legend with toggles ---------- */
export function Legend({ series, hidden = [], onToggle, className }: { series: SeriesDef[]; hidden?: string[]; onToggle?: (key: string) => void; className?: string }) {
  if (series.length < 2) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5", className)}>
      {series.map((s) => {
        const off = hidden.includes(s.key);
        return (
          <button key={s.key} onClick={() => onToggle?.(s.key)} disabled={!onToggle} aria-pressed={!off}
            className={cn("flex items-center gap-1.5 text-xs transition", off ? "text-fg-faint line-through" : "text-fg-dim hover:text-fg", !onToggle && "cursor-default")}>
            <i className="h-2 w-2 rounded-full" style={{ background: off ? "#47474e" : s.color }} />{s.name}
          </button>
        );
      })}
    </div>
  );
}

function ChartBox({ height, children }: { height: number; children: React.ReactElement }) {
  const mounted = useMounted();
  return <div style={{ height }} className="w-full">{mounted ? <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer> : <div className="skeleton h-full w-full" />}</div>;
}

/* ---------- Area (single / stacked / overlay) ---------- */
export function AreaSeriesChart({ data, series, money, height = 260, stacked, hidden = [], xKey = "label", brush, curve = "monotone", refLine }: {
  data: Row[]; series: SeriesDef[]; money?: boolean; height?: number; stacked?: boolean; hidden?: string[]; xKey?: string; brush?: boolean; curve?: "monotone" | "linear"; refLine?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const live = series.filter((s) => !hidden.includes(s.key));
  return (
    <ChartBox height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={stacked ? 0.55 : 0.32} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} interval="preserveStartEnd" />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={money ? 54 : 44} tickFormatter={yFmt(money)} />
        <Tooltip content={<ChartTip money={money} />} cursor={{ stroke: "rgba(255,255,255,0.22)", strokeDasharray: "3 3" }} />
        {refLine != null && <ReferenceLine y={refLine} stroke="rgba(255,255,255,0.25)" strokeDasharray="4 4" />}
        {live.map((s) => (
          <Area key={s.key} type={curve} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} fill={`url(#${uid}-${s.key})`}
            stackId={stacked ? "a" : undefined} isAnimationActive animationDuration={900} dot={false}
            activeDot={{ r: 4, stroke: "#08080a", strokeWidth: 2, fill: s.color }} />
        ))}
        {brush && <Brush dataKey={xKey} height={26} stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.03)" travellerWidth={8} tickFormatter={() => ""} />}
      </AreaChart>
    </ChartBox>
  );
}

/* ---------- Lines (comparison) ---------- */
export function LinesChart({ data, series, money, height = 260, dashed = [] }: { data: Row[]; series: SeriesDef[]; money?: boolean; height?: number; dashed?: string[] }) {
  return (
    <ChartBox height={height}>
      <LineChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} interval="preserveStartEnd" />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={money ? 54 : 44} tickFormatter={yFmt(money)} />
        <Tooltip content={<ChartTip money={money} />} cursor={{ stroke: "rgba(255,255,255,0.22)", strokeDasharray: "3 3" }} />
        {series.map((s) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} strokeDasharray={dashed.includes(s.key) ? "5 5" : undefined}
            activeDot={{ r: 4, stroke: "#08080a", strokeWidth: 2, fill: s.color }} animationDuration={900} />
        ))}
      </LineChart>
    </ChartBox>
  );
}

/* ---------- Bars ---------- */
export function BarsChart({ data, series, money, height = 240, stacked, horizontal, xKey = "label" }: { data: Row[]; series: SeriesDef[]; money?: boolean; height?: number; stacked?: boolean; horizontal?: boolean; xKey?: string }) {
  return (
    <ChartBox height={height}>
      <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid vertical={horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={yFmt(money)} />
            <YAxis type="category" dataKey={xKey} tick={{ ...AXIS, fill: "#a1a1a8" }} tickLine={false} axisLine={false} width={96} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} minTickGap={20} interval="preserveStartEnd" />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={money ? 54 : 40} tickFormatter={yFmt(money)} />
          </>
        )}
        <Tooltip content={<ChartTip money={money} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={stacked ? "s" : undefined} maxBarSize={30}
            radius={horizontal ? [0, 4, 4, 0] : stacked ? (i === series.length - 1 ? [4, 4, 0, 0] : 0) : [4, 4, 0, 0]} animationDuration={800} />
        ))}
      </BarChart>
    </ChartBox>
  );
}

/* ---------- Sparkline ---------- */
export function Sparkline({ values, color = "#ededee", height = 36, positive }: { values: number[]; color?: string; height?: number; positive?: boolean }) {
  const id = useId().replace(/:/g, "");
  const mounted = useMounted();
  const data = values.map((v, i) => ({ i, v }));
  const c = positive === undefined ? color : positive ? "#6fcf9f" : "#ef7f8a";
  if (!mounted) return <div style={{ height }} />;
  return (
    <div style={{ height }} className="w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.3} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient></defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area type="monotone" dataKey="v" stroke={c} strokeWidth={1.5} fill={`url(#${id})`} dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------- Donut ---------- */
export function Donut({ data, colors, centerLabel, centerValue, money = true, size = 168 }: { data: { name: string; value: number }[]; colors: readonly string[]; centerLabel?: string; centerValue?: string; money?: boolean; size?: number }) {
  const mounted = useMounted();
  const [active, setActive] = useState<number | null>(null);
  const total = data.reduce((a, d) => a + d.value, 0);
  const a = active != null ? data[active] : null;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      {mounted && (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={2} stroke="none" startAngle={90} endAngle={-270}
              onMouseEnter={(_, i) => setActive(i)} onMouseLeave={() => setActive(null)} animationDuration={900}>
              {data.map((d, i) => <Cell key={d.name} fill={colors[i % colors.length]} opacity={active == null || active === i ? 1 : 0.35} style={{ transition: "opacity .25s", outline: "none" }} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-[10px] uppercase tracking-wider text-fg-mute">{a ? a.name : centerLabel}</span>
        <span className="tabular text-lg font-medium tracking-tight">{a ? (money ? fmtMoney(a.value) : fmtNum(a.value)) : centerValue}</span>
        {a && <span className="tabular text-[11px] text-fg-dim">{((a.value / total) * 100).toFixed(1)}%</span>}
      </div>
    </div>
  );
}

/* ---------- Forecast ---------- */
export function ForecastChart({ data, height = 260 }: { data: Row[]; height?: number }) {
  const rows = data.map((d) => ({ ...d, band: d.lo != null && d.hi != null ? [d.lo as number, d.hi as number] : null }));
  return (
    <ChartBox height={height}>
      <ComposedChart data={rows as never[]} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={54} tickFormatter={yFmt(true)} domain={["auto", "auto"]} />
        <Tooltip content={<ChartTip money hide={["band"]} />} cursor={{ stroke: "rgba(255,255,255,0.22)", strokeDasharray: "3 3" }} />
        <Area dataKey="band" name="80% range" stroke="none" fill="#338ced" fillOpacity={0.14} isAnimationActive={false} />
        <Line type="monotone" dataKey="actual" name="Actual" stroke="#ededee" strokeWidth={2} dot={false} connectNulls={false} />
        <Line type="monotone" dataKey="forecast" name="Forecast" stroke="#338ced" strokeWidth={2} strokeDasharray="5 5" dot={false} />
      </ComposedChart>
    </ChartBox>
  );
}

/* ---------- Block chart dispatcher ---------- */
export function AIChart({ block }: { block: Extract<Block, { type: "chart" }> }) {
  const data = block.data as Row[];
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-fg">{block.title}</p>
        {block.kind !== "forecast" && <Legend series={block.series} />}
        {block.kind === "forecast" && (
          <div className="flex gap-4 text-xs text-fg-dim">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#ededee]" />Actual</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#338ced]" />Forecast</span>
          </div>
        )}
      </div>
      {block.kind === "area" && <AreaSeriesChart data={data} series={block.series} money={block.money} height={210} stacked={block.series.length > 1} />}
      {block.kind === "bar" && <BarsChart data={data} series={block.series} money={block.money} height={210} />}
      {block.kind === "line" && <LinesChart data={data} series={block.series} money={block.money} height={210} />}
      {block.kind === "forecast" && <ForecastChart data={data} height={220} />}
    </div>
  );
}
