"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Lightbulb } from "lucide-react";
import type { Block } from "@/lib/ai";
import { AIChart } from "@/components/charts";
import { Badge } from "@/components/ui";
import { cn, fmtDelta } from "@/lib/utils";

export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className={cn("text-[14.5px] leading-[1.75] text-fg-dim", className)}>
      {parts.map((p, i) => (p.startsWith("**") ? <strong key={i} className="font-medium text-fg">{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>))}
    </p>
  );
}

function Typed({ text, onDone }: { text: string; onDone: () => void }) {
  const words = text.split(" ");
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= words.length) { onDone(); return; }
    const t = setTimeout(() => setN((x) => Math.min(words.length, x + 3)), 28);
    return () => clearTimeout(t);
  }, [n, words.length, onDone]);
  return <RichText text={words.slice(0, n).join(" ")} />;
}

export function Delta({ value, invert }: { value: number; invert?: boolean }) {
  const good = invert ? value <= 0 : value >= 0;
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("tabular inline-flex items-center gap-0.5 text-xs font-medium", good ? "text-pos" : "text-neg")}>
      <Icon className="h-3 w-3" />{fmtDelta(value).replace(/^[+−]/, "")}
    </span>
  );
}

function BlockView({ b, typed, onDone }: { b: Block; typed: boolean; onDone: () => void }) {
  useEffect(() => {
    if (b.type === "text" && typed) return;
    const t = setTimeout(onDone, typed ? 520 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  switch (b.type) {
    case "text":
      return typed ? <Typed text={b.text} onDone={onDone} /> : <RichText text={b.text} />;
    case "metrics":
      return (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {b.items.map((m) => (
            <div key={m.label} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <p className="text-[11px] text-fg-mute">{m.label}</p>
              <p className="tabular mt-1 text-lg font-medium tracking-tight text-fg">{m.value}</p>
              {m.delta !== undefined && <Delta value={m.delta} invert={m.invert} />}
            </div>
          ))}
        </div>
      );
    case "chart": return <AIChart block={b} />;
    case "table":
      return (
        <div className="overflow-hidden rounded-xl border border-white/[0.07]">
          {b.title && <p className="border-b border-white/[0.07] px-4 py-2.5 text-[13px] font-medium">{b.title}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead><tr className="border-b border-white/[0.07] text-fg-mute">{b.columns.map((c) => <th key={c} className="whitespace-nowrap px-4 py-2.5 font-medium">{c}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, i) => (
                <tr key={i} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02]">{r.map((c, j) => <td key={j} className={cn("px-4 py-2.5", j === 0 ? "font-medium text-fg" : "tabular text-fg-dim")}>{c}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      );
    case "recs":
      return (
        <div className="space-y-2">
          <p className="eyebrow flex items-center gap-2"><Lightbulb className="h-3 w-3" />Recommendations</p>
          {b.items.map((r) => (
            <div key={r.title} className="flex items-start justify-between gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div><p className="text-[13.5px] font-medium text-fg">{r.title}</p><p className="mt-1 text-[13px] leading-relaxed text-fg-mute">{r.detail}</p></div>
              <Badge tone={r.impact === "High" ? "pos" : r.impact === "Medium" ? "warn" : "neutral"}>{r.impact} impact</Badge>
            </div>
          ))}
        </div>
      );
  }
}

/** Renders blocks. With `animate`, blocks reveal one after another and text types in. */
export function AIBlocks({ blocks, animate = false, onDone }: { blocks: Block[]; animate?: boolean; onDone?: () => void }) {
  const [shown, setShown] = useState(animate ? 1 : blocks.length);
  useEffect(() => { if (!animate) setShown(blocks.length); }, [animate, blocks.length]);
  useEffect(() => { if (animate && shown > blocks.length) onDone?.(); /* eslint-disable-next-line */ }, [shown]);
  return (
    <div className="space-y-4">
      {blocks.slice(0, shown).map((b, i) => (
        <motion.div key={i} initial={animate ? { opacity: 0, y: 10 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <BlockView b={b} typed={animate && i === shown - 1} onDone={() => setShown((s) => (s === i + 1 ? s + 1 : s))} />
        </motion.div>
      ))}
    </div>
  );
}
