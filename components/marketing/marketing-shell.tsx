"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { ButtonLink, Button } from "@/components/ui";
import { DemoModal } from "@/components/demo-modal";
import { DevTopBar } from "@/components/devtop-bar";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const DemoCtx = createContext<() => void>(() => {});
export const useDemo = () => useContext(DemoCtx);

const LINKS = [
  { href: "/#product", label: "Product" },
  { href: "/#features", label: "Capabilities" },
  { href: "/#how", label: "How it works" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const [demo, setDemo] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { document.body.style.overflow = menu ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [menu]);

  return (
    <DemoCtx.Provider value={() => setDemo(true)}>
      <header className={cn("fixed inset-x-0 top-0 z-50 transition-all duration-500", scrolled ? "glass border-x-0 border-t-0" : "border-b border-transparent")}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-lg px-3.5 py-2 text-[13.5px] text-fg-dim transition hover:bg-white/[0.05] hover:text-fg">{l.label}</Link>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <ButtonLink href="/dashboard" size="sm">Open dashboard</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/login" variant="ghost" size="sm">Sign in</ButtonLink>
                <ButtonLink href="/register" size="sm">Start free trial</ButtonLink>
              </>
            )}
          </div>
          <button className="grid h-10 w-10 place-items-center rounded-lg text-fg-dim md:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            {menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        <AnimatePresence>
          {menu && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "100vh" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden bg-ink-950/95 backdrop-blur-xl md:hidden">
              <div className="space-y-1 px-5 pt-4">
                {LINKS.map((l, i) => (
                  <motion.div key={l.href} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i + 0.1 }}>
                    <Link href={l.href} onClick={() => setMenu(false)} className="block border-b border-white/[0.06] py-4 text-2xl font-light tracking-tight">{l.label}</Link>
                  </motion.div>
                ))}
                <div className="flex gap-3 pt-6">
                  {user ? <ButtonLink href="/dashboard" size="lg" className="flex-1">Open dashboard</ButtonLink> : (
                    <><ButtonLink href="/login" variant="secondary" size="lg" className="flex-1">Sign in</ButtonLink><ButtonLink href="/register" size="lg" className="flex-1">Start trial</ButtonLink></>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main>{children}</main>

      <footer className="relative border-t border-white/[0.06] bg-ink-950">
        <div className="mx-auto max-w-7xl px-5 pb-10 pt-16 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
            <div>
              <Logo />
              <p className="mt-5 max-w-xs text-[13.5px] leading-relaxed text-fg-mute">The decision layer for modern business. One living model of your company, explained in plain language.</p>
              <div className="mt-6 inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-fg-dim">
                <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-pos" />All systems operational
              </div>
            </div>
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              {[
                { t: "Product", l: [["Dashboard", "/dashboard"], ["AI Intelligence", "/intelligence"], ["Analytics", "/analytics"], ["Pricing", "/#pricing"]] },
                { t: "Company", l: [["About", "/#top"], ["Customers", "/#proof"], ["Careers", "/#top"], ["Contact", "#demo"]] },
                { t: "Resources", l: [["Documentation", "/#how"], ["Changelog", "/#features"], ["Security", "/#faq"], ["Status", "/#top"]] },
                { t: "Legal", l: [["Privacy", "/#top"], ["Terms", "/#top"], ["DPA", "/#top"], ["Cookies", "/#top"]] },
              ].map((c) => (
                <div key={c.t}>
                  <p className="eyebrow mb-4">{c.t}</p>
                  <ul className="space-y-2.5">
                    {c.l.map(([label, href]) => (
                      <li key={label}>
                        {href === "#demo" ? <button onClick={() => setDemo(true)} className="text-[13.5px] text-fg-dim transition hover:text-fg">{label}</button> :
                          <Link href={href} className="text-[13.5px] text-fg-dim transition hover:text-fg">{label}</Link>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-14 flex flex-col items-start justify-between gap-3 border-t border-white/[0.06] pt-6 text-xs text-fg-mute sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} NEXORA Technologies. All rights reserved.</p>
            <Button variant="ghost" size="sm" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Back to top ↑</Button>
          </div>
        </div>
        <DevTopBar />
      </footer>
      <DemoModal open={demo} onClose={() => setDemo(false)} />
    </DemoCtx.Provider>
  );
}
