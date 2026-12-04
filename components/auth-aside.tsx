"use client";

import { motion } from "framer-motion";
import { Logo } from "@/components/logo";
import { DrawPath } from "@/components/reveal";

export function AuthAside() {
  const pts = [12, 18, 15, 24, 22, 31, 29, 40, 38, 52, 49, 63, 70];
  const d = pts.map((v, i) => `${i === 0 ? "M" : "L"}${(i / (pts.length - 1)) * 400} ${140 - v * 1.7}`).join(" ");
  return (
    <aside className="noise relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.07] p-12 lg:flex" style={{ background: "radial-gradient(80% 60% at 20% 0%, rgba(255,255,255,0.1), transparent 60%), #08080a" }}>
      <div className="grid-lines absolute inset-0 opacity-70" aria-hidden />
      <div className="relative"><Logo /></div>
      <div className="relative">
        <svg viewBox="0 0 400 150" className="mb-10 w-full max-w-md" aria-hidden>
          <defs><linearGradient id="aa" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".22" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
          <DrawPath d={`${d} L400 150 L0 150 Z`} fill="url(#aa)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1, duration: 1 }} />
          <DrawPath d={d} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2, ease: "easeInOut" }} />
          <motion.circle cx="400" cy={140 - 70 * 1.7} r="4" fill="#fff" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 2 }} />
        </svg>
        <p className="max-w-md text-balance font-serif text-[2.1rem] leading-[1.15] text-fg">“We stopped debating the numbers and started acting on them.”</p>
        <p className="mt-5 text-sm text-fg-mute">Amelia Kovac · CFO, Halcyon Freight</p>
      </div>
      <p className="relative font-mono text-[11px] uppercase tracking-[0.14em] text-fg-faint">Encrypted · Role-based · Audited</p>
    </aside>
  );
}
