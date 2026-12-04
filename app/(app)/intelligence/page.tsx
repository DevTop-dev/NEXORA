"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Check, Download, FileText, MessageSquare, Plus, Printer, Sparkles, Trash2, Wand2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { AIBlocks } from "@/components/ai-blocks";
import { Badge, Button, EmptyState, ErrorState, Modal, Segmented, Select, Skeleton, useMounted } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useDoc } from "@/lib/use-doc";
import { getStore } from "@/lib/db";
import { answer, buildReport, REPORT_TEMPLATES, SUGGESTED_PROMPTS, type AIResponse, type Report, type ReportKind } from "@/lib/ai";
import { getDataset, RANGES, type RangeKey } from "@/lib/data";
import { bumpUsage, logActivity, type Usage } from "@/lib/activity";
import { PLANS, type Subscription } from "@/lib/plans";
import { exportReportJSON, exportReportMarkdown } from "@/lib/export";
import { cn, sleep, timeAgo, uid } from "@/lib/utils";
import { useToast } from "@/components/toast";

interface Msg { id: string; role: "user" | "assistant"; text?: string; response?: AIResponse; at: string }
interface Convo { id: string; title: string; updatedAt: string; messages: Msg[] }

export default function IntelligencePage() {
  const { user } = useAuth();
  const toast = useToast();
  const mounted = useMounted();
  const ds = useMemo(() => (mounted ? getDataset() : []), [mounted]);
  const [tab, setTab] = useState<"assistant" | "reports">("assistant");
  const convos = useDoc<Convo[]>("conversations", []);
  const reports = useDoc<Report[]>("reports", []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [anim, setAnim] = useState<{ id: string; phase: "thinking" | "answer"; step: number } | null>(null);
  const [viewing, setViewing] = useState<Report | null>(null);
  const [generating, setGenerating] = useState<ReportKind | null>(null);
  const [range, setRange] = useState<RangeKey>("30d");
  const scroller = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const autoRan = useRef(false);

  const active = convos.value.find((c) => c.id === activeId) ?? null;
  const busy = anim !== null;

  // initial tab + auto-run question from ?q=
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("tab") === "reports") setTab("reports");
  }, []);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [active?.messages.length, anim?.phase, anim?.step]);

  const send = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q || busy || !ds.length || !user) return;
    if (q.length > 500) { toast("Question is too long", { kind: "error", body: "Keep it under 500 characters." }); return; }
    // plan limits
    try {
      const store = getStore(user.id);
      const [sub, usage] = await Promise.all([store.get<Subscription | null>("subscription", null), store.get<Usage>("usage", { month: "", aiQueries: 0 })]);
      const plan = PLANS.find((p) => p.id === (sub?.plan ?? "growth"))!;
      if (usage.month === new Date().toISOString().slice(0, 7) && usage.aiQueries >= plan.limits.queries) {
        toast("Monthly AI query limit reached", { kind: "error", body: "Upgrade your plan from Account → Subscription." }); return;
      }
    } catch { /* limits are best effort */ }

    const res = answer(q, ds);
    const now = new Date().toISOString();
    const userMsg: Msg = { id: uid("m"), role: "user", text: q, at: now };
    const aiMsg: Msg = { id: uid("m"), role: "assistant", response: res, at: now };
    let id = activeId;
    convos.update((list) => {
      if (id && list.some((c) => c.id === id)) return list.map((c) => (c.id === id ? { ...c, updatedAt: now, messages: [...c.messages, userMsg, aiMsg] } : c));
      id = uid("c");
      return [{ id, title: q.length > 48 ? `${q.slice(0, 48)}…` : q, updatedAt: now, messages: [userMsg, aiMsg] }, ...list];
    });
    setActiveId(id); setInput("");
    setAnim({ id: aiMsg.id, phase: "thinking", step: 0 });
    void bumpUsage(user.id);
    for (let i = 1; i < res.steps.length; i++) { await sleep(620); setAnim((a) => (a ? { ...a, step: i } : a)); }
    await sleep(560);
    setAnim((a) => (a ? { ...a, phase: "answer" } : a));
  }, [busy, ds, user, activeId, convos, toast]);

  useEffect(() => {
    if (autoRan.current || !ds.length || convos.loading) return;
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) { autoRan.current = true; setTab("assistant"); void send(q); window.history.replaceState(null, "", "/intelligence"); }
  }, [ds.length, convos.loading, send]);

  const deleteConvo = (id: string) => { convos.update((l) => l.filter((c) => c.id !== id)); if (activeId === id) setActiveId(null); };

  const generate = async (kind: ReportKind) => {
    if (!ds.length || !user) return;
    setGenerating(kind);
    await sleep(1100);
    const r = buildReport(kind, ds, range);
    reports.update((l) => [r, ...l].slice(0, 30));
    setGenerating(null);
    void logActivity(user.id, `Generated report “${r.title}”`);
    toast("Report ready", { body: r.title });
    setViewing(r);
  };

  const print = () => setTimeout(() => window.print(), 250);

  return (
    <>
      <div className="no-print">
        <PageHeader title="AI Intelligence" subtitle="Ask questions about your business in plain language and generate board-ready reports."
          actions={<Segmented id="itab" value={tab} onChange={setTab} options={[{ value: "assistant", label: <span className="flex items-center gap-1.5"><MessageSquare className="h-3.5 w-3.5" />Assistant</span> }, { value: "reports", label: <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" />Reports{reports.value.length > 0 && <span className="rounded bg-white/10 px-1.5 text-[11px]">{reports.value.length}</span>}</span> }]} />} />

        {tab === "assistant" ? (
          <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
            {/* conversations */}
            <aside className="surface hidden max-h-[calc(100vh-14rem)] flex-col p-3 lg:flex">
              <Button variant="secondary" size="sm" className="mb-3 w-full" onClick={() => { setActiveId(null); setInput(""); }}><Plus className="h-3.5 w-3.5" />New conversation</Button>
              <div className="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1">
                {convos.loading ? <><Skeleton className="h-10" /><Skeleton className="mt-1 h-10" /></> : convos.value.length === 0 ? <p className="px-2 py-6 text-center text-xs text-fg-mute">Your conversations will be saved here.</p> :
                  convos.value.map((c) => (
                    <div key={c.id} className={cn("group flex items-center gap-1 rounded-lg transition", c.id === activeId ? "bg-white/[0.07]" : "hover:bg-white/[0.04]")}>
                      <button onClick={() => setActiveId(c.id)} className="min-w-0 flex-1 px-3 py-2.5 text-left"><p className="truncate text-[13px] text-fg-dim">{c.title}</p><p className="text-[11px] text-fg-faint">{timeAgo(c.updatedAt)}</p></button>
                      <button onClick={() => deleteConvo(c.id)} aria-label={`Delete ${c.title}`} className="mr-1.5 grid h-7 w-7 place-items-center rounded-md text-fg-faint opacity-0 transition hover:bg-white/10 hover:text-neg group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>))}
              </div>
            </aside>

            {/* mobile conversation switcher */}
            <div className="flex items-end gap-2 lg:hidden">
              <Select className="flex-1" value={activeId ?? ""} onChange={(v) => setActiveId(v || null)} options={[{ value: "", label: "New conversation" }, ...convos.value.map((c) => ({ value: c.id, label: c.title }))]} />
              {activeId && <Button variant="secondary" className="h-11" onClick={() => deleteConvo(activeId)} aria-label="Delete conversation"><Trash2 className="h-4 w-4" /></Button>}
            </div>

            {/* chat */}
            <section className="surface flex h-[calc(100vh-14rem)] min-h-[520px] flex-col overflow-hidden">
              {convos.error && <div className="p-4"><ErrorState message={`Sync problem: ${convos.error}`} /></div>}
              <div ref={scroller} className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
                {!active ? (
                  <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
                    <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.05]"><Sparkles className="h-5 w-5" /></div>
                    <h2 className="text-2xl font-medium tracking-tight">What would you like to know?</h2>
                    <p className="mt-2 text-sm text-fg-mute">Answers are computed from your live metrics, with charts, tables and recommendations.</p>
                    <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
                      {SUGGESTED_PROMPTS.slice(0, 6).map((p) => (
                        <button key={p} disabled={!ds.length} onClick={() => send(p)} className="group rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-left text-[13px] text-fg-dim transition hover:border-white/20 hover:bg-white/[0.05] hover:text-fg">
                          {p}<span className="ml-1 inline-block opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100">→</span>
                        </button>))}
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto max-w-3xl space-y-7">
                    {active.messages.map((m) => (
                      <div key={m.id}>
                        {m.role === "user" ? (
                          <div className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-white px-4 py-2.5 text-[14px] text-black">{m.text}</p></div>
                        ) : (
                          <div className="flex gap-3.5">
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.05]"><Sparkles className="h-3.5 w-3.5" /></span>
                            <div className="min-w-0 flex-1">
                              {anim?.id === m.id && anim.phase === "thinking" ? (
                                <ul className="space-y-1.5 pt-1">{m.response!.steps.slice(0, anim.step + 1).map((s, i) => (
                                  <motion.li key={s} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 text-[13px] text-fg-mute">
                                    {i < anim.step ? <Check className="h-3.5 w-3.5 text-pos" /> : <span className="h-3.5 w-3.5 animate-spin rounded-full border border-fg-mute border-t-transparent" />}{s}…</motion.li>))}</ul>
                              ) : (
                                <>
                                  <p className="mb-3 text-[13px] font-medium text-fg">{m.response!.title}</p>
                                  <AIBlocks blocks={m.response!.blocks} animate={anim?.id === m.id} onDone={() => setAnim((a) => (a?.id === m.id ? null : a))} />
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                    <div ref={bottom} />
                  </div>
                )}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="border-t border-white/[0.07] p-3 sm:p-4">
                <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2 transition focus-within:border-white/30 focus-within:shadow-[0_0_0_4px_rgba(255,255,255,0.04)]">
                  <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} maxLength={500} placeholder={busy ? "NEXORA is analysing…" : "Ask about revenue, churn, channels, forecasts…"} aria-label="Ask a question"
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
                    className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-fg-faint" />
                  <Button type="submit" size="sm" className="h-10 w-10 shrink-0 !rounded-xl !px-0" disabled={!input.trim() || busy || !ds.length} aria-label="Send"><ArrowUp className="h-4 w-4" /></Button>
                </div>
              </form>
            </section>
          </div>
        ) : (
          <div className="space-y-10">
            <div>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div><h2 className="text-[15px] font-medium">Generate a report</h2><p className="mt-1 text-[13px] text-fg-mute">Reports are built from your data for the selected period and saved to your library.</p></div>
                <Select value={range} onChange={(v) => setRange(v as RangeKey)} className="w-44" options={RANGES.map((r) => ({ value: r.key, label: `Period: ${r.label}` }))} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {REPORT_TEMPLATES.map((t) => (
                  <div key={t.kind} className="surface flex flex-col p-5">
                    <Wand2 className="h-4 w-4 text-fg-dim" /><h3 className="mt-4 text-[15px] font-medium">{t.title}</h3><p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-fg-mute">{t.desc}</p>
                    <Button variant="secondary" size="sm" className="mt-5 w-full" loading={generating === t.kind} disabled={generating !== null || !ds.length} onClick={() => generate(t.kind)}>{generating === t.kind ? "Generating…" : "Generate"}</Button>
                  </div>))}
              </div>
            </div>
            <div>
              <h2 className="mb-4 text-[15px] font-medium">Report library</h2>
              {reports.loading ? <Skeleton className="h-24" /> : reports.value.length === 0 ? (
                <EmptyState icon={<FileText className="h-5 w-5" />} title="No reports yet" body="Generate your first report above. It will be saved here so you can reopen, export or print it any time." />
              ) : (
                <ul className="surface divide-y divide-white/[0.06]">
                  {reports.value.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                      <FileText className="h-4 w-4 shrink-0 text-fg-mute" />
                      <button onClick={() => setViewing(r)} className="min-w-0 flex-1 text-left"><p className="truncate text-sm font-medium transition hover:text-white">{r.title}</p><p className="text-xs text-fg-mute">{timeAgo(r.createdAt)} · {r.blocks.length} sections</p></button>
                      <Badge>{r.kind}</Badge>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => exportReportMarkdown(r)} aria-label="Download markdown"><Download className="h-3.5 w-3.5" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => { reports.update((l) => l.filter((x) => x.id !== r.id)); toast("Report deleted"); }} aria-label="Delete report"><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </li>))}
                </ul>)}
            </div>
          </div>
        )}
      </div>

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.title ?? ""} description={viewing ? `Generated ${new Date(viewing.createdAt).toLocaleString()}` : undefined} width="max-w-3xl">
        {viewing && (
          <>
            <div className="mb-5 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => exportReportMarkdown(viewing)}><Download className="h-3.5 w-3.5" />Markdown</Button>
              <Button size="sm" variant="secondary" onClick={() => exportReportJSON(viewing)}><Download className="h-3.5 w-3.5" />JSON</Button>
              <Button size="sm" variant="secondary" onClick={print}><Printer className="h-3.5 w-3.5" />Print / PDF</Button>
            </div>
            <AIBlocks blocks={viewing.blocks} />
          </>
        )}
      </Modal>
      {viewing && <div className="print-sheet"><h1 style={{ fontSize: 24, marginBottom: 16 }}>{viewing.title}</h1><AIBlocks blocks={viewing.blocks} /></div>}
    </>
  );
}
