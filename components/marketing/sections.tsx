"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, CheckCircle2, ChevronDown, Database, GitMerge, Plus, ShieldCheck, Sparkles, Target, Users, Zap } from "lucide-react";
import { Reveal } from "@/components/reveal";
import { Badge, Button, ButtonLink, Segmented, Spotlight, useMounted } from "@/components/ui";
import { AIBlocks } from "@/components/ai-blocks";
import { useDemo } from "@/components/marketing/marketing-shell";
import { PLANS, priceFor } from "@/lib/plans";
import { answer, SUGGESTED_PROMPTS } from "@/lib/ai";
import { getDataset } from "@/lib/data";
import { cn } from "@/lib/utils";

/* ---------- Section heading ---------- */
export function Heading({ eyebrow, title, em, body, center = true }: { eyebrow: string; title: string; em?: string; body?: string; center?: boolean }) {
  return (
    <Reveal className={cn("max-w-3xl", center && "mx-auto text-center")}>
      <p className="eyebrow mb-5">{eyebrow}</p>
      <h2 className="text-balance text-[clamp(2rem,4.6vw,3.6rem)] font-medium leading-[1.04] tracking-tightest text-gradient">
        {title} {em && <span className="font-serif font-normal italic">{em}</span>}
      </h2>
      {body && <p className="mt-5 text-pretty text-[16.5px] leading-relaxed text-fg-dim">{body}</p>}
    </Reveal>
  );
}

/* ---------- Logo cloud ---------- */
const BRANDS = [
  ["HALCYON", "tracking-[0.3em] font-light"], ["Meridian", "font-serif italic text-2xl"], ["ORBIS", "tracking-[0.5em] font-semibold"], ["kestrel", "lowercase tracking-tight font-semibold text-xl"],
  ["Ardent&Co", "font-serif text-2xl"], ["LUMEN", "tracking-[0.35em] font-medium"], ["northgate", "lowercase font-light tracking-widest text-xl"], ["Vantage", "font-semibold tracking-tight text-xl"],
];
export function LogoCloud() {
  return (
    <section id="proof" className="relative border-y border-white/[0.06] py-12">
      <p className="eyebrow mb-8 text-center">Trusted by finance and growth teams at ambitious companies</p>
      <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_15%,#000_85%,transparent)]">
        <div className="flex w-max animate-marquee gap-16 pr-16">
          {[...BRANDS, ...BRANDS].map(([n, c], i) => <span key={i} className={cn("whitespace-nowrap text-lg text-fg-mute transition hover:text-fg", c)}>{n}</span>)}
        </div>
      </div>
    </section>
  );
}

export function Stats() {
  const items = [["$4.2B", "revenue analysed monthly"], ["38 ms", "median query latency"], ["2.1M", "insights delivered"], ["99.99%", "platform availability"]];
  return (
    <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] lg:grid-cols-4">
        {items.map(([v, l], i) => (
          <Reveal key={l} delay={i * 0.08} className="bg-ink-950 p-7 sm:p-9">
            <p className="tabular text-[clamp(1.8rem,3.4vw,2.8rem)] font-medium tracking-tightest text-gradient">{v}</p>
            <p className="mt-1.5 text-[13px] text-fg-mute">{l}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------- Features (bento) ---------- */
function VisualModel() {
  const nodes = ["Stripe", "Salesforce", "Postgres", "HubSpot", "BigQuery", "Snowflake"];
  return (
    <div className="relative mt-6 h-44">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 176" preserveAspectRatio="none" aria-hidden>
        {nodes.map((_, i) => { const x = 40 + i * 64; return <motion.path key={i} d={`M${x} 18 C ${x} 90, 200 70, 200 128`} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="3 4" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.4, delay: i * 0.1 }} />; })}
      </svg>
      <div className="absolute inset-x-0 top-0 flex justify-between px-1">
        {nodes.map((n) => <span key={n} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] text-fg-dim">{n}</span>)}
      </div>
      <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/20 bg-white px-4 py-2 text-xs font-semibold text-black shadow-[0_0_40px_rgba(255,255,255,0.3)]"><GitMerge className="h-3.5 w-3.5" />Unified model</div>
    </div>
  );
}
function VisualInsights() {
  const rows = ["Enterprise +14.2% vs last period", "Churn risk: 6 accounts at 30d inactivity", "APAC conversion up 1.9 pts"];
  return <div className="mt-6 space-y-2">{rows.map((r, i) => (
    <motion.div key={r} initial={{ opacity: 0, x: -14 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.15 * i, duration: 0.6 }} className="flex items-center gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[12px] text-fg-dim">
      <i className={cn("h-1.5 w-1.5 rounded-full", i === 1 ? "bg-warn" : "bg-pos")} />{r}</motion.div>))}</div>;
}
function VisualForecast() {
  return (
    <svg viewBox="0 0 300 110" className="mt-6 w-full" aria-hidden>
      <defs><linearGradient id="fv" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#338ced" stopOpacity=".3" /><stop offset="1" stopColor="#338ced" stopOpacity="0" /></linearGradient></defs>
      <motion.path d="M0 92 C 40 88, 60 70, 100 66 S 150 50, 180 42" fill="none" stroke="#ededee" strokeWidth="2" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.4 }} />
      <motion.path d="M180 42 C 210 34, 240 26, 300 12" fill="none" stroke="#338ced" strokeWidth="2" strokeDasharray="5 5" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1, delay: 1.2 }} />
      <path d="M180 42 L300 -8 L300 36 Z" fill="url(#fv)" />
      <line x1="180" x2="180" y1="0" y2="110" stroke="rgba(255,255,255,0.15)" strokeDasharray="2 4" />
    </svg>
  );
}
function VisualAsk() {
  return (
    <div className="mt-6 space-y-2 text-[12px]">
      <div className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-white px-3 py-2 text-black">Why did APAC revenue dip?</div>
      <div className="w-fit max-w-[90%] rounded-xl rounded-bl-sm border border-white/10 bg-white/[0.04] px-3 py-2 text-fg-dim">Two enterprise renewals slipped into next month — about <span className="text-fg">$212K</span>.</div>
    </div>
  );
}
function VisualAnomaly() {
  return (
    <svg viewBox="0 0 300 100" className="mt-6 w-full" aria-hidden>
      <motion.path d="M0 60 L30 56 L60 62 L90 54 L120 58 L150 14 L180 56 L210 60 L240 52 L270 58 L300 54" fill="none" stroke="#ededee" strokeWidth="1.6" strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.4 }} />
      <circle cx="150" cy="14" r="9" fill="#e76624" fillOpacity=".18" /><circle cx="150" cy="14" r="3.5" fill="#e76624" />
    </svg>
  );
}
function VisualGov() {
  return (
    <div className="mt-6 flex items-center justify-between">
      <div className="flex -space-x-2">{["AK", "LM", "JR", "SP"].map((n) => <span key={n} className="grid h-8 w-8 place-items-center rounded-full border-2 border-ink-950 bg-ink-600 text-[10px] font-medium text-fg-dim">{n}</span>)}</div>
      <div className="flex gap-1.5">{["Viewer", "Analyst", "Admin"].map((r, i) => <span key={r} className={cn("rounded-md border px-2 py-1 font-mono text-[10px]", i === 1 ? "border-white/30 bg-white/10 text-fg" : "border-white/10 text-fg-mute")}>{r}</span>)}</div>
    </div>
  );
}

export function Features() {
  const cards = [
    { i: Database, t: "One model of your company", d: "Connect billing, CRM, product and warehouse data. NEXORA reconciles definitions once so every team trusts the same number.", v: <VisualModel />, span: "lg:col-span-2" },
    { i: Sparkles, t: "Autonomous insights", d: "Always-on analysts surface what moved, what is at risk and what is working — before you ask.", v: <VisualInsights /> },
    { i: Target, t: "Forecasting you can defend", d: "Transparent models with confidence bands, backtests and scenario controls.", v: <VisualForecast /> },
    { i: Zap, t: "Ask in plain language", d: "Questions become governed queries, charts and recommendations in seconds.", v: <VisualAsk /> },
    { i: ShieldCheck, t: "Anomaly detection", d: "Weekday-aware baselines flag real deviations and ignore the noise.", v: <VisualAnomaly /> },
    { i: Users, t: "Governed collaboration", d: "Role-based access, shared reports and audit trails that satisfy your security team.", v: <VisualGov />, span: "lg:col-span-2" },
  ];
  return (
    <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24 sm:px-8 sm:py-32">
      <Heading eyebrow="Capabilities" title="Everything your leadership team needs to" em="decide with confidence." body="From raw data to board-ready answers — one platform, designed to disappear into the way you already work." />
      <div className="mt-16 grid gap-4 lg:grid-cols-3">
        {cards.map((c, i) => (
          <Reveal key={c.t} delay={(i % 3) * 0.08} className={c.span}>
            <Spotlight className="h-full p-6 sm:p-7">
              <c.i className="h-5 w-5 text-fg-dim" strokeWidth={1.5} />
              <h3 className="mt-5 text-[17px] font-medium tracking-tight">{c.t}</h3>
              <p className="mt-2 max-w-md text-[14px] leading-relaxed text-fg-mute">{c.d}</p>
              {c.v}
            </Spotlight>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------- How it works ---------- */
const STEPS = [
  { t: "Connect", d: "Link your sources in minutes with read-only connectors. Historical data is backfilled automatically.", icon: Database },
  { t: "Model", d: "NEXORA maps entities, reconciles metric definitions and builds a governed semantic layer — no SQL required.", icon: GitMerge },
  { t: "Decide", d: "Receive ranked insights, forecasts and recommended actions, delivered where your team already works.", icon: Target },
];
function StepVisual({ i }: { i: number }) {
  if (i === 0) return (
    <div className="space-y-2.5">{["Stripe · billing", "Salesforce · pipeline", "Postgres · product events", "HubSpot · marketing"].map((s, k) => (
      <motion.div key={s} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 * k }} className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-[13px]">
        <span className="text-fg-dim">{s}</span><motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5 + 0.2 * k, type: "spring" }} className="flex items-center gap-1.5 text-xs text-pos"><CheckCircle2 className="h-3.5 w-3.5" />Synced</motion.span>
      </motion.div>))}</div>
  );
  if (i === 1) return (
    <div className="space-y-2 font-mono text-[12px]">{[["Revenue", "sum(invoice.amount) − refunds"], ["MRR", "recurring(revenue) / 30d"], ["Churn", "lost_accounts / opening_accounts"], ["NRR", "(MRR + expansion − churn) / MRR"]].map(([a, b], k) => (
      <motion.div key={a} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 * k }} className="flex gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3"><span className="w-16 text-fg">{a}</span><span className="text-fg-mute">{b}</span></motion.div>))}</div>
  );
  return (
    <div className="space-y-3">
      {[["Reallocate 12% of paid budget to Partners", "High"], ["Launch save-play for 6 inactive accounts", "High"], ["Raise Self-serve annual discount to 25%", "Medium"]].map(([t, im], k) => (
        <motion.div key={t} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 * k }} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3.5 text-[13px]">
          <span className="text-fg-dim">{t}</span><Badge tone={im === "High" ? "pos" : "warn"}>{im}</Badge></motion.div>))}
    </div>
  );
}
export function HowItWorks() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => { if (!auto) return; const t = setTimeout(() => setI((x) => (x + 1) % 3), 6000); return () => clearTimeout(t); }, [i, auto]);
  return (
    <section id="how" className="relative scroll-mt-20 border-y border-white/[0.06] bg-gradient-to-b from-transparent via-white/[0.015] to-transparent py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Heading eyebrow="How it works" title="From scattered data to" em="clear decisions." />
        <div className="mt-16 grid items-center gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div className="space-y-2" role="tablist">
            {STEPS.map((s, k) => (
              <button key={s.t} role="tab" aria-selected={i === k} onClick={() => { setI(k); setAuto(false); }} className={cn("group relative w-full overflow-hidden rounded-2xl border p-5 text-left transition-all duration-500 sm:p-6", i === k ? "border-white/15 bg-white/[0.04]" : "border-transparent hover:bg-white/[0.02]")}>
                <div className="flex items-start gap-4">
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg border font-mono text-xs transition", i === k ? "border-white bg-white text-black" : "border-white/10 text-fg-mute")}>0{k + 1}</span>
                  <div><h3 className={cn("text-lg font-medium tracking-tight transition", i === k ? "text-fg" : "text-fg-dim")}>{s.t}</h3>
                    <AnimatePresence initial={false}>{i === k && <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden pt-2 text-[14px] leading-relaxed text-fg-mute">{s.d}</motion.p>}</AnimatePresence></div>
                </div>
                {i === k && auto && <motion.span key={`p${k}`} className="absolute bottom-0 left-0 h-px bg-white/70" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: 6, ease: "linear" }} />}
              </button>
            ))}
          </div>
          <div className="surface min-h-[320px] p-5 sm:p-7">
            <div className="mb-5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-fg-mute">{(() => { const I = STEPS[i].icon; return <I className="h-3.5 w-3.5" />; })()}{STEPS[i].t}</div>
            <AnimatePresence mode="wait"><motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}><StepVisual i={i} /></motion.div></AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Ask NEXORA live demo ---------- */
export function AskDemo() {
  const mounted = useMounted();
  const ds = useMemo(() => (mounted ? getDataset() : []), [mounted]);
  const [q, setQ] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "thinking" | "answer">("idle");
  const [step, setStep] = useState(0);
  const res = useMemo(() => (q && ds.length ? answer(q, ds) : null), [q, ds]);
  const run = (p: string) => { setQ(p); setPhase("thinking"); setStep(0); };
  useEffect(() => {
    if (phase !== "thinking" || !res) return;
    const t = setInterval(() => setStep((s) => { if (s + 1 >= res.steps.length) { clearInterval(t); setTimeout(() => setPhase("answer"), 450); return s; } return s + 1; }), 650);
    return () => clearInterval(t);
  }, [phase, res]);
  const prompts = SUGGESTED_PROMPTS.slice(0, 5);
  return (
    <section className="mx-auto max-w-5xl px-5 py-24 sm:px-8 sm:py-32">
      <Heading eyebrow="Try it" title="Ask your business" em="anything." body="This is the real analysis engine running on a sample company. Pick a question." />
      <Reveal className="mt-12">
        <div className="surface p-4 sm:p-6">
          <div className="flex flex-wrap gap-2">
            {prompts.map((p) => <button key={p} onClick={() => run(p)} disabled={!mounted} className={cn("rounded-full border px-3.5 py-1.5 text-[13px] transition", q === p ? "border-white bg-white text-black" : "border-white/10 text-fg-dim hover:border-white/25 hover:text-fg")}>{p}</button>)}
          </div>
          <div className="mt-5 min-h-[260px] rounded-xl border border-white/[0.06] bg-black/30 p-5">
            {phase === "idle" && <div className="grid h-[220px] place-items-center text-center text-sm text-fg-mute"><div><Sparkles className="mx-auto mb-3 h-5 w-5" />Select a question to see NEXORA analyse the data.</div></div>}
            {phase !== "idle" && res && (
              <div className="space-y-4">
                <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-white px-4 py-2.5 text-sm text-black">{q}</div>
                {phase === "thinking" && <div className="space-y-1.5">{res.steps.slice(0, step + 1).map((s, k) => <motion.p key={s} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 text-[13px] text-fg-mute">{k < step ? <Check className="h-3.5 w-3.5 text-pos" /> : <span className="h-3.5 w-3.5 animate-spin rounded-full border border-fg-mute border-t-transparent" />}{s}</motion.p>)}</div>}
                {phase === "answer" && <><p className="text-[13px] font-medium">{res.title}</p><AIBlocks key={q} blocks={res.blocks} animate /></>}
              </div>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ---------- Pricing ---------- */
export function Pricing() {
  const [interval, setInterval_] = useState<"month" | "year">("year");
  const demo = useDemo();
  return (
    <section id="pricing" className="relative scroll-mt-20 border-t border-white/[0.06] py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Heading eyebrow="Pricing" title="Simple pricing that" em="scales with you." body="Start with a 14-day free trial on any plan. No credit card required." />
        <Reveal className="mt-10 flex justify-center">
          <Segmented id="bill" value={interval} onChange={setInterval_} options={[{ value: "month", label: "Monthly" }, { value: "year", label: <span>Annual <span className="ml-1 text-[11px] opacity-70">−20%</span></span> }]} />
        </Reveal>
        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          {PLANS.map((p, i) => {
            const price = priceFor(p, interval);
            return (
              <Reveal key={p.id} delay={i * 0.1}>
                <div className={cn("relative flex h-full flex-col rounded-2xl border p-7", p.featured ? "border-white/30 bg-gradient-to-b from-white/[0.09] to-white/[0.02] shadow-glow" : "surface border-white/[0.08]")}>
                  {p.featured && <span className="absolute -top-3 left-7 rounded-full bg-white px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-black">Most popular</span>}
                  <h3 className="text-lg font-medium">{p.name}</h3>
                  <p className="mt-1.5 text-[13.5px] text-fg-mute">{p.tagline}</p>
                  <div className="mt-7 flex items-baseline gap-1.5">
                    {price === null ? <span className="text-4xl font-medium tracking-tightest">Custom</span> : (
                      <><AnimatePresence mode="popLayout"><motion.span key={price} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="tabular text-5xl font-medium tracking-tightest">${price}</motion.span></AnimatePresence><span className="text-sm text-fg-mute">/ month</span></>
                    )}
                  </div>
                  <p className="mt-1 h-4 text-xs text-fg-mute">{price !== null && interval === "year" ? `Billed annually · $${price * 12}/yr` : ""}</p>
                  <div className="mt-6">
                    {p.id === "enterprise" ? <Button variant="secondary" size="lg" className="w-full" onClick={demo}>{p.cta}</Button> : <ButtonLink href={`/register?plan=${p.id}`} variant={p.featured ? "primary" : "secondary"} size="lg" className="w-full">{p.cta}</ButtonLink>}
                  </div>
                  <ul className="mt-7 space-y-3 border-t border-white/[0.07] pt-7">
                    {p.features.map((f) => <li key={f} className="flex items-start gap-2.5 text-[13.5px] text-fg-dim"><Check className="mt-0.5 h-4 w-4 shrink-0 text-fg" />{f}</li>)}
                  </ul>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------- Testimonials ---------- */
export function Testimonials() {
  const quotes = [
    { q: "NEXORA replaced three dashboards and a weekly spreadsheet ritual. Our board pack now writes itself, and the numbers finally agree.", n: "Amelia Kovac", r: "CFO, Halcyon Freight", big: true },
    { q: "The forecast caught a soft quarter two months early. We reallocated spend and landed above plan.", n: "Jonas Reiter", r: "VP Growth, Meridian Labs" },
    { q: "It is the first analytics tool our executives actually open every morning.", n: "Priya Natarajan", r: "COO, Orbis Capital" },
  ];
  return (
    <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
      <Heading eyebrow="Customers" title="Loved by teams that" em="run on numbers." />
      <div className="mt-16 grid gap-4 lg:grid-cols-5">
        {quotes.map((t, i) => (
          <Reveal key={t.n} delay={i * 0.1} className={t.big ? "lg:col-span-3 lg:row-span-2" : "lg:col-span-2"}>
            <Spotlight className="flex h-full flex-col justify-between p-7 sm:p-9">
              <p className={cn("text-pretty font-serif leading-[1.25] text-fg", t.big ? "text-[clamp(1.6rem,2.8vw,2.4rem)]" : "text-xl")}>“{t.q}”</p>
              <div className="mt-8 flex items-center gap-3.5">
                <span className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-xs font-medium">{t.n.split(" ").map((s) => s[0]).join("")}</span>
                <div><p className="text-sm font-medium">{t.n}</p><p className="text-[13px] text-fg-mute">{t.r}</p></div>
              </div>
            </Spotlight>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------- FAQ ---------- */
const FAQ = [
  ["How does NEXORA connect to our data?", "Through read-only connectors for billing, CRM, product analytics and data warehouses. Setup takes minutes, and NEXORA never writes to your systems."],
  ["Can we trust the AI's answers?", "Every answer is computed from your governed metrics, shows its underlying tables and charts, and is reproducible. NEXORA explains its reasoning instead of asking for blind trust."],
  ["Where is our data stored and who can see it?", "Data is encrypted in transit and at rest, isolated per workspace, and protected by row-level security. Enterprise plans add SSO, audit logs and regional data residency."],
  ["Can I export reports?", "Yes. Export any view as CSV or JSON, print to PDF, and save snapshots to your report library to share with the team."],
  ["What happens after the trial?", "You choose a plan or your workspace pauses — nothing is deleted. You can upgrade, downgrade or cancel at any time from your account."],
];
export function FAQSection() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 pb-24 sm:px-8 sm:pb-32">
      <Heading eyebrow="FAQ" title="Questions," em="answered." />
      <Reveal className="mt-12 divide-y divide-white/[0.07] border-y border-white/[0.07]">
        {FAQ.map(([q, a], i) => (
          <div key={q}>
            <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-6 py-5 text-left text-[15.5px] font-medium transition hover:text-white">
              {q}<motion.span animate={{ rotate: open === i ? 45 : 0 }} className="text-fg-mute"><Plus className="h-4 w-4" /></motion.span>
            </button>
            <AnimatePresence initial={false}>{open === i && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden"><p className="pb-6 pr-10 text-[14.5px] leading-relaxed text-fg-mute">{a}</p></motion.div>}</AnimatePresence>
          </div>
        ))}
      </Reveal>
    </section>
  );
}

/* ---------- Final CTA ---------- */
export function FinalCTA() {
  const demo = useDemo();
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="px-5 pb-24 sm:px-8 sm:pb-32">
      <Reveal>
        <div ref={ref} className="noise relative mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-white/10 px-6 py-20 text-center sm:py-28" style={{ background: "radial-gradient(70% 90% at 50% 0%, rgba(255,255,255,0.14), rgba(255,255,255,0.02) 60%, transparent), #0a0a0c" }}>
          <div className="grid-lines absolute inset-0 opacity-60" aria-hidden />
          <h2 className="relative text-balance text-[clamp(2.2rem,5.4vw,4.4rem)] font-medium leading-[1.02] tracking-tightest text-gradient">Make your next decision <span className="font-serif font-normal italic">your best one.</span></h2>
          <p className="relative mx-auto mt-5 max-w-lg text-[16px] text-fg-dim">Join the teams turning data into confident action. Set up in minutes.</p>
          <div className="relative mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink href="/register" size="lg">Start free trial <ArrowRight className="h-4 w-4" /></ButtonLink>
            <Button variant="secondary" size="lg" onClick={demo}>Talk to sales</Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
