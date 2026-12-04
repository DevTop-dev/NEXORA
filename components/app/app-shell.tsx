"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Bell, Brain, CornerDownLeft, FileText, LayoutDashboard, LogOut, Menu, Search, Settings, Sparkles, User, X, CreditCard } from "lucide-react";
import { Logo } from "@/components/logo";
import { useAuth } from "@/lib/auth";
import { cn, initials, timeAgo } from "@/lib/utils";
import { getStore } from "@/lib/db";
import type { Activity } from "@/lib/activity";
import { defaultSubscription, PLANS, type Subscription } from "@/lib/plans";
import { useDoc } from "@/lib/use-doc";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/intelligence", label: "AI Intelligence", icon: Brain },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/account", label: "Account", icon: Settings },
];

function useClickOutside(ref: React.RefObject<HTMLElement | null>, on: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) on(); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && on();
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [ref, on, active]);
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const { user } = useAuth();
  const { value: sub } = useDoc<Subscription>("subscription", defaultSubscription());
  const plan = PLANS.find((p) => p.id === sub.plan)!;
  return (
    <div className="flex h-full flex-col p-4">
      <div className="px-2 pb-6 pt-1"><Logo href="/dashboard" /></div>
      <nav className="space-y-1" aria-label="Application">
        {NAV.map((n) => {
          const on = path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} onClick={onNavigate} className={cn("relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors", on ? "text-fg" : "text-fg-mute hover:bg-white/[0.04] hover:text-fg-dim")}>
              {on && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.06]" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              <n.icon className="relative h-4 w-4" strokeWidth={1.6} /><span className="relative">{n.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto space-y-3">
        <Link href="/account?tab=subscription" onClick={onNavigate} className="surface block p-3.5 transition hover:border-white/20">
          <p className="eyebrow">Plan</p>
          <p className="mt-1.5 text-sm font-medium">{plan.name}{sub.status === "trialing" && <span className="ml-2 text-xs font-normal text-fg-mute">Trial</span>}</p>
          <p className="mt-0.5 text-xs text-fg-mute">Manage subscription →</p>
        </Link>
        <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-[11px] font-medium">{initials(user?.name ?? "")}</span>
          <div className="min-w-0"><p className="truncate text-[13px] font-medium">{user?.name}</p><p className="truncate text-xs text-fg-mute">{user?.company || user?.email}</p></div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Command palette ---------- */
function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const items = useMemo(() => {
    const base = [
      { label: "Go to Dashboard", icon: LayoutDashboard, run: () => router.push("/dashboard") },
      { label: "Go to AI Intelligence", icon: Brain, run: () => router.push("/intelligence") },
      { label: "Go to Analytics", icon: BarChart3, run: () => router.push("/analytics") },
      { label: "Open reports library", icon: FileText, run: () => router.push("/intelligence?tab=reports") },
      { label: "Edit profile", icon: User, run: () => router.push("/account?tab=profile") },
      { label: "Manage subscription", icon: CreditCard, run: () => router.push("/account?tab=subscription") },
    ].filter((i) => i.label.toLowerCase().includes(q.toLowerCase()));
    if (q.trim().length > 2) base.unshift({ label: `Ask NEXORA: “${q.trim()}”`, icon: Sparkles, run: () => router.push(`/intelligence?q=${encodeURIComponent(q.trim())}`) });
    return base;
  }, [q, router]);
  useEffect(() => { if (open) { setQ(""); setSel(0); setTimeout(() => input.current?.focus(), 40); } }, [open]);
  useEffect(() => setSel(0), [q]);
  const run = (i: number) => { items[i]?.run(); onClose(); };
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[95] flex items-start justify-center px-4 pt-[14vh]" role="dialog" aria-modal="true" aria-label="Command palette">
          <motion.div className="absolute inset-0 bg-black/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="glass relative w-full max-w-xl overflow-hidden rounded-2xl shadow-glow" style={{ background: "rgba(12,12,15,0.94)" }}>
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-4">
              <Search className="h-4 w-4 text-fg-mute" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or ask NEXORA anything…" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-faint"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
                  if (e.key === "Enter") run(sel);
                  if (e.key === "Escape") onClose();
                }} />
              <kbd className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-fg-mute">ESC</kbd>
            </div>
            <ul className="max-h-80 overflow-y-auto p-2" role="listbox">
              {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-fg-mute">No results.</li>}
              {items.map((it, i) => (
                <li key={it.label} role="option" aria-selected={i === sel}>
                  <button onMouseEnter={() => setSel(i)} onClick={() => run(i)} className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition", i === sel ? "bg-white/[0.07] text-fg" : "text-fg-dim")}>
                    <it.icon className="h-4 w-4 shrink-0 text-fg-mute" /><span className="truncate">{it.label}</span>{i === sel && <CornerDownLeft className="ml-auto h-3.5 w-3.5 text-fg-mute" />}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function Notifications() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Activity[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(ref, close, open);
  const load = useCallback(() => { if (user) getStore(user.id).get<Activity[]>("activity", []).then((a) => setItems(a.slice(0, 6))).catch(() => undefined); }, [user]);
  useEffect(() => { load(); window.addEventListener("nexora:activity", load); return () => window.removeEventListener("nexora:activity", load); }, [load]);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="Notifications" aria-expanded={open} className="relative grid h-9 w-9 place-items-center rounded-lg text-fg-dim transition hover:bg-white/[0.06] hover:text-fg">
        <Bell className="h-4 w-4" />{items.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-white" />}
      </button>
      <AnimatePresence>{open && (
        <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} className="glass absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-xl shadow-glow" style={{ background: "rgba(12,12,15,0.96)" }}>
          <p className="border-b border-white/[0.07] px-4 py-3 text-[13px] font-medium">Your activity</p>
          {items.length === 0 ? <p className="px-4 py-8 text-center text-[13px] text-fg-mute">Nothing yet. Actions you take will appear here.</p> :
            <ul className="max-h-80 divide-y divide-white/[0.05] overflow-y-auto">{items.map((a) => <li key={a.id} className="px-4 py-3"><p className="text-[13px] text-fg-dim">{a.text}</p><p className="mt-0.5 text-[11px] text-fg-mute">{timeAgo(a.at)}</p></li>)}</ul>}
        </motion.div>)}</AnimatePresence>
    </div>
  );
}

function UserMenu() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(ref, close, open);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="Account menu" aria-expanded={open} className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-[11px] font-medium transition hover:border-white/30">{initials(user?.name ?? "")}</button>
      <AnimatePresence>{open && (
        <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} className="glass absolute right-0 top-11 z-50 w-60 overflow-hidden rounded-xl p-1.5 shadow-glow" style={{ background: "rgba(12,12,15,0.96)" }}>
          <div className="px-3 py-2.5"><p className="truncate text-[13px] font-medium">{user?.name}</p><p className="truncate text-xs text-fg-mute">{user?.email}</p></div>
          <div className="my-1 h-px bg-white/[0.07]" />
          {[["Profile", "/account?tab=profile"], ["Settings", "/account?tab=settings"], ["Subscription", "/account?tab=subscription"]].map(([l, h]) => (
            <button key={l} onClick={() => { router.push(h); close(); }} className="flex w-full rounded-lg px-3 py-2 text-left text-[13px] text-fg-dim transition hover:bg-white/[0.06] hover:text-fg">{l}</button>
          ))}
          <div className="my-1 h-px bg-white/[0.07]" />
          <button onClick={async () => { await signOut(); router.replace("/"); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] text-fg-dim transition hover:bg-white/[0.06] hover:text-fg"><LogOut className="h-3.5 w-3.5" />Sign out</button>
        </motion.div>)}</AnimatePresence>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const [cmd, setCmd] = useState(false);
  const path = usePathname();
  useEffect(() => setDrawer(false), [path]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmd((c) => !c); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const title = NAV.find((n) => path.startsWith(n.href))?.label ?? "NEXORA";

  return (
    <div className="min-h-screen">
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-[240px] border-r border-white/[0.06] bg-ink-950 lg:block"><SidebarContent /></aside>
      <AnimatePresence>
        {drawer && (
          <div className="no-print fixed inset-0 z-[60] lg:hidden">
            <motion.div className="absolute inset-0 bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "spring", stiffness: 380, damping: 38 }} className="absolute inset-y-0 left-0 w-[260px] border-r border-white/10 bg-ink-950"><SidebarContent onNavigate={() => setDrawer(false)} /></motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="lg:pl-[240px]">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/[0.06] bg-ink-950/80 px-4 backdrop-blur-xl sm:px-8">
          <button className="grid h-9 w-9 place-items-center rounded-lg text-fg-dim hover:bg-white/[0.06] lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <h2 className="text-[15px] font-medium tracking-tight">{title}</h2>
          <button onClick={() => setCmd(true)} className="ml-auto hidden h-9 w-72 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-[13px] text-fg-mute transition hover:border-white/20 sm:flex">
            <Search className="h-3.5 w-3.5" />Search or ask…<kbd className="ml-auto rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
          </button>
          <button onClick={() => setCmd(true)} className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-fg-dim hover:bg-white/[0.06] sm:hidden" aria-label="Search"><Search className="h-4 w-4" /></button>
          <Notifications /><UserMenu />
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
      <CommandPalette open={cmd} onClose={() => setCmd(false)} />
    </div>
  );
}
