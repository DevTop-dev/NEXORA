"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, CreditCard, Download, Lock, Settings as SettingsIcon, ShieldCheck, User as UserIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Badge, Button, EmptyState, Input, Modal, Segmented, Select, Skeleton, Switch } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useDoc } from "@/lib/use-doc";
import { getStore } from "@/lib/db";
import { logActivity, type Usage } from "@/lib/activity";
import { PLANS, defaultSubscription, priceFor, type Invoice, type Plan, type Subscription } from "@/lib/plans";
import { ROLES, cardBrand, hasErrors, validateCard, validatePasswordChange, validateProfile, passwordStrength, type Errors } from "@/lib/validators";
import { cn, download, initials, uid } from "@/lib/utils";
import { useToast } from "@/components/toast";

type Tab = "profile" | "settings" | "subscription";
interface Settings { weeklyDigest: boolean; anomalyAlerts: boolean; productUpdates: boolean; compactNumbers: boolean }
const DEFAULT_SETTINGS: Settings = { weeklyDigest: true, anomalyAlerts: true, productUpdates: false, compactNumbers: true };

const card = "surface p-6 sm:p-7";

/* ---------------- Profile ---------------- */
function ProfileTab() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: user?.name ?? "", company: user?.company ?? "", role: user?.role || ROLES[0] });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const dirty = f.name !== user?.name || f.company !== user?.company || f.role !== user?.role;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = validateProfile(f); setErrors(er); if (hasErrors(er) || !user) return;
    setBusy(true); const r = await updateProfile(f); setBusy(false);
    if (r.error) toast("Couldn't update profile", { kind: "error", body: r.error });
    else { toast("Profile updated"); void logActivity(user.id, "Updated profile"); }
  };
  if (!user) return null;
  return (
    <form onSubmit={submit} noValidate className={card}>
      <div className="mb-8 flex items-center gap-5">
        <span className="grid h-16 w-16 place-items-center rounded-full border border-white/15 bg-gradient-to-b from-white/15 to-white/[0.03] text-lg font-medium">{initials(f.name)}</span>
        <div><p className="text-lg font-medium">{user.name}</p><p className="text-sm text-fg-mute">{user.email}</p><p className="mt-1 text-xs text-fg-faint">Member since {new Date(user.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p></div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Full name" value={f.name} onChange={(e) => { setF({ ...f, name: e.target.value }); setErrors({ ...errors, name: undefined }); }} error={errors.name} />
        <Input label="Email" value={user.email} disabled hint="Email changes are managed by your administrator." readOnly />
        <Input label="Company" value={f.company} onChange={(e) => { setF({ ...f, company: e.target.value }); setErrors({ ...errors, company: undefined }); }} error={errors.company} />
        <Select label="Role" value={f.role} onChange={(v) => setF({ ...f, role: v })} options={ROLES.map((r) => ({ value: r, label: r }))} error={errors.role} />
      </div>
      <div className="mt-7 flex justify-end gap-2">
        <Button type="button" variant="ghost" disabled={!dirty} onClick={() => setF({ name: user.name, company: user.company, role: user.role || ROLES[0] })}>Discard</Button>
        <Button type="submit" loading={busy} disabled={!dirty}>Save changes</Button>
      </div>
    </form>
  );
}
/* ---------------- Settings ---------------- */
function SettingsTab() {
  const { user, updatePassword, deleteAccount } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const s = useDoc<Settings>("settings", DEFAULT_SETTINGS);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "reset" | "delete">(null);
  const [typed, setTyped] = useState("");
  const [working, setWorking] = useState(false);
  const str = passwordStrength(pw.next);

  const toggle = (k: keyof Settings) => (v: boolean) => { s.update((d) => ({ ...d, [k]: v })); };
  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = validatePasswordChange(pw); setErrors(er); if (hasErrors(er)) return;
    setBusy(true); const r = await updatePassword(pw.current, pw.next); setBusy(false);
    if (r.error) setErrors({ current: r.error }); else { setPw({ current: "", next: "", confirm: "" }); toast("Password updated"); if (user) void logActivity(user.id, "Changed password"); }
  };
  const reset = async () => {
    if (!user) return; setWorking(true);
    const st = getStore(user.id);
    await Promise.all(["dashboard", "conversations", "reports", "activity", "usage"].map((k) => st.set(k, k === "dashboard" ? null : k === "usage" ? { month: "", aiQueries: 0 } : [])));
    setWorking(false); setConfirm(null); toast("Workspace data reset", { body: "Dashboard layout, conversations and reports were cleared." });
    setTimeout(() => window.location.assign("/dashboard"), 700);
  };
  const del = async () => {
    setWorking(true); const r = await deleteAccount(); setWorking(false);
    if (r.error) toast("Couldn't delete account", { kind: "error", body: r.error }); else { setConfirm(null); router.replace("/"); }
  };

  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="text-[15px] font-medium">Notifications & display</h2>
        <p className="mt-1 text-[13px] text-fg-mute">{s.loading ? "Loading…" : "Changes are saved automatically."}</p>
        <div className="mt-3 divide-y divide-white/[0.06]">
          {s.loading ? <Skeleton className="h-40" /> : <>
            <Switch checked={s.value.weeklyDigest} onChange={toggle("weeklyDigest")} label="Weekly performance digest" description="A Monday summary of the metrics that moved." />
            <Switch checked={s.value.anomalyAlerts} onChange={toggle("anomalyAlerts")} label="Anomaly alerts" description="Be notified when revenue deviates from its expected pattern." />
            <Switch checked={s.value.productUpdates} onChange={toggle("productUpdates")} label="Product updates" description="New features and release notes." />
            <Switch checked={s.value.compactNumbers} onChange={toggle("compactNumbers")} label="Compact number format" description="Show $1.2M instead of $1,200,000 in summaries." />
          </>}
        </div>
      </section>

      <form onSubmit={changePw} noValidate className={card}>
        <h2 className="flex items-center gap-2 text-[15px] font-medium"><Lock className="h-4 w-4 text-fg-dim" />Password</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Input label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => { setPw({ ...pw, current: e.target.value }); setErrors({ ...errors, current: undefined }); }} error={errors.current} />
          <div>
            <Input label="New password" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => { setPw({ ...pw, next: e.target.value }); setErrors({ ...errors, next: undefined }); }} error={errors.next} />
            {pw.next && <p className="mt-1.5 text-xs text-fg-mute">Strength: <span className={str.score < 2 ? "text-neg" : str.score < 3 ? "text-warn" : "text-pos"}>{str.label}</span></p>}
          </div>
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => { setPw({ ...pw, confirm: e.target.value }); setErrors({ ...errors, confirm: undefined }); }} error={errors.confirm} />
        </div>
        <div className="mt-6 flex justify-end"><Button type="submit" loading={busy} variant="secondary">Update password</Button></div>
      </form>

      <section className={cn(card, "border-neg/20")}>
        <h2 className="flex items-center gap-2 text-[15px] font-medium text-neg"><AlertTriangle className="h-4 w-4" />Danger zone</h2>
        <div className="mt-4 divide-y divide-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="text-sm font-medium">Reset workspace data</p><p className="text-[13px] text-fg-mute">Clears your dashboard layout, conversations, reports and activity.</p></div><Button variant="danger" onClick={() => setConfirm("reset")}>Reset data</Button></div>
          <div className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="text-sm font-medium">Delete account</p><p className="text-[13px] text-fg-mute">Permanently removes your workspace and all stored data.</p></div><Button variant="danger" onClick={() => { setTyped(""); setConfirm("delete"); }}>Delete account</Button></div>
        </div>
      </section>

      <Modal open={confirm === "reset"} onClose={() => setConfirm(null)} title="Reset workspace data?" description="This can't be undone.">
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger" loading={working} onClick={reset}>Reset data</Button></div>
      </Modal>
      <Modal open={confirm === "delete"} onClose={() => setConfirm(null)} title="Delete your account?" description="Type DELETE to confirm. All data will be permanently removed.">
        <Input label="Confirmation" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" />
        <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger" loading={working} disabled={typed !== "DELETE"} onClick={del}>Delete account</Button></div>
      </Modal>
    </div>
  );
}

/* ---------------- Subscription ---------------- */
function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, (used / limit) * 100);
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[13px]"><span className="text-fg-dim">{label}</span><span className="tabular text-fg-mute">{used.toLocaleString()} / {limit.toLocaleString()}</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className={cn("h-full rounded-full transition-all duration-700", pct > 85 ? "bg-warn" : "bg-white/80")} style={{ width: `${Math.max(2, pct)}%` }} /></div>
    </div>
  );
}

function SubscriptionTab() {
  const { user } = useAuth();
  const toast = useToast();
  const sub = useDoc<Subscription>("subscription", defaultSubscription());
  const [usage, setUsage] = useState<Usage>({ month: "", aiQueries: 0 });
  const [target, setTarget] = useState<Plan | null>(null);
  const [interval, setIntervalV] = useState<"month" | "year">("month");
  const [cardF, setCardF] = useState({ name: "", number: "", expiry: "", cvc: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false);

  useEffect(() => { if (user) getStore(user.id).get<Usage>("usage", { month: "", aiQueries: 0 }).then(setUsage).catch(() => undefined); }, [user]);
  useEffect(() => setIntervalV(sub.value.interval), [sub.value.interval]);

  const cur = PLANS.find((p) => p.id === sub.value.plan)!;
  const month = new Date().toISOString().slice(0, 7);
  const queries = usage.month === month ? usage.aiQueries : 0;
  const needsCard = !sub.value.card;

  const open = (p: Plan) => {
    if (p.id === "enterprise") { toast("Our sales team will reach out", { kind: "info", body: "Use “Book a demo” on the homepage to speak with us." }); return; }
    setErrors({}); setCardF({ name: "", number: "", expiry: "", cvc: "" }); setTarget(p);
  };

  const confirm = async () => {
    if (!target || !user) return;
    if (needsCard) { const er = validateCard(cardF); setErrors(er); if (hasErrors(er)) return; }
    setBusy(true);
    await new Promise((r) => setTimeout(r, 900));
    const price = priceFor(target, interval) ?? 0;
    const amount = interval === "year" ? price * 12 : price;
    const renews = new Date(Date.now() + (interval === "year" ? 365 : 30) * 86400000).toISOString();
    const invoice: Invoice = { id: `INV-${uid("").slice(1, 7).toUpperCase()}`, date: new Date().toISOString(), amount, status: "Paid", plan: `${target.name} (${interval === "year" ? "annual" : "monthly"})` };
    const cardInfo = needsCard ? { brand: cardBrand(cardF.number), last4: cardF.number.replace(/\s/g, "").slice(-4) } : sub.value.card;
    sub.update((s) => ({ ...s, plan: target.id, interval, status: "active", trialEndsAt: null, renewsAt: renews, card: cardInfo, invoices: [invoice, ...s.invoices] }));
    await sub.flush();
    void logActivity(user.id, `Switched to the ${target.name} plan`);
    setBusy(false); setTarget(null); toast(`You're on ${target.name}`, { body: "Your subscription has been updated." });
  };

  const fmtCard = (v: string) => v.replace(/\D/g, "").slice(0, 19).replace(/(.{4})/g, "$1 ").trim();
  const fmtExp = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d; };

  if (sub.loading) return <Skeleton className="h-96" />;
  const s = sub.value;
  return (
    <div className="space-y-4">
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <div className="flex items-center gap-3"><h2 className="text-xl font-medium tracking-tight">{cur.name}</h2><Badge tone={s.status === "active" ? "pos" : s.status === "trialing" ? "warn" : "neg"}>{s.status === "trialing" ? "Free trial" : s.status === "active" ? "Active" : "Canceled"}</Badge></div>
            <p className="mt-1.5 text-sm text-fg-mute">
              {s.status === "trialing" && `Trial ends ${new Date(s.trialEndsAt ?? s.renewsAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}. Add a payment method to continue.`}
              {s.status === "active" && `Renews ${new Date(s.renewsAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · billed ${s.interval === "year" ? "annually" : "monthly"}.`}
              {s.status === "canceled" && `Access continues until ${new Date(s.renewsAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.`}
            </p>
            {s.card && <p className="mt-3 inline-flex items-center gap-2 text-[13px] text-fg-dim"><CreditCard className="h-4 w-4" />{s.card.brand} ending in {s.card.last4}</p>}
          </div>
          {s.status === "canceled" ? <Button onClick={() => { sub.update((x) => ({ ...x, status: "active" })); toast("Subscription resumed"); }}>Resume subscription</Button>
            : s.status === "active" && <Button variant="ghost" onClick={() => setCancel(true)}>Cancel subscription</Button>}
        </div>
        <div className="mt-7 grid gap-5 border-t border-white/[0.07] pt-6 sm:grid-cols-3">
          <Meter label="Seats" used={1} limit={cur.limits.seats} /><Meter label="Data sources" used={3} limit={cur.limits.sources} /><Meter label="AI queries this month" used={queries} limit={cur.limits.queries} />
        </div>
      </section>

      <section className={card}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h2 className="text-[15px] font-medium">Change plan</h2>
          <Segmented id="acc-int" value={interval} onChange={setIntervalV} options={[{ value: "month", label: "Monthly" }, { value: "year", label: "Annual −20%" }]} /></div>
        <div className="grid gap-3 lg:grid-cols-3">
          {PLANS.map((p) => {
            const price = priceFor(p, interval); const isCur = p.id === s.plan && interval === s.interval && s.status !== "trialing";
            return (
              <div key={p.id} className={cn("flex flex-col rounded-xl border p-5", isCur ? "border-white/35 bg-white/[0.05]" : "border-white/[0.08]")}>
                <div className="flex items-center justify-between"><h3 className="font-medium">{p.name}</h3>{p.id === s.plan && <Badge>Current</Badge>}</div>
                <p className="tabular mt-3 text-3xl font-medium tracking-tight">{price === null ? "Custom" : `$${price}`}{price !== null && <span className="text-sm font-normal text-fg-mute"> / mo</span>}</p>
                <ul className="mt-4 flex-1 space-y-2">{p.features.slice(0, 4).map((f) => <li key={f} className="flex items-center gap-2 text-[13px] text-fg-dim"><Check className="h-3.5 w-3.5 text-fg" />{f}</li>)}</ul>
                <Button className="mt-5 w-full" variant={isCur ? "secondary" : "primary"} disabled={isCur} onClick={() => open(p)}>{isCur ? "Current plan" : p.id === "enterprise" ? "Contact sales" : p.id === s.plan ? "Update billing" : "Switch to " + p.name}</Button>
              </div>);
          })}
        </div>
      </section>

      <section className={card}>
        <h2 className="mb-4 text-[15px] font-medium">Invoices</h2>
        {s.invoices.length === 0 ? <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No invoices yet" body="Invoices appear here after your first payment." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-[13px]">
            <thead><tr className="border-b border-white/[0.07] text-fg-mute"><th className="py-2.5 font-medium">Invoice</th><th className="font-medium">Date</th><th className="font-medium">Plan</th><th className="text-right font-medium">Amount</th><th /></tr></thead>
            <tbody>{s.invoices.map((i) => (
              <tr key={i.id} className="border-b border-white/[0.04] last:border-0"><td className="py-3 font-mono text-xs">{i.id}</td><td className="text-fg-dim">{new Date(i.date).toLocaleDateString()}</td><td className="text-fg-dim">{i.plan}</td><td className="tabular text-right">${i.amount.toLocaleString()}</td>
                <td className="text-right"><Button size="sm" variant="ghost" aria-label={`Download ${i.id}`} onClick={() => download(`${i.id}.txt`, `NEXORA Technologies\nInvoice ${i.id}\nDate: ${new Date(i.date).toDateString()}\nCustomer: ${user?.name} (${user?.email})\nPlan: ${i.plan}\nAmount: $${i.amount}\nStatus: ${i.status}\n`)}><Download className="h-3.5 w-3.5" /></Button></td></tr>))}</tbody>
          </table></div>)}
      </section>

      <Modal open={!!target} onClose={() => !busy && setTarget(null)} title={target ? `Switch to ${target.name}` : ""} description={target ? `$${priceFor(target, interval)} per month, billed ${interval === "year" ? "annually" : "monthly"}.` : undefined}>
        {needsCard ? (
          <div className="space-y-4">
            <p className="flex items-start gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] p-3 text-xs text-fg-mute"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Demo checkout: no payment is processed and only the card brand and last four digits are stored.</p>
            <Input label="Name on card" value={cardF.name} onChange={(e) => { setCardF({ ...cardF, name: e.target.value }); setErrors({ ...errors, name: undefined }); }} error={errors.name} autoComplete="cc-name" />
            <Input label="Card number" inputMode="numeric" value={cardF.number} onChange={(e) => { setCardF({ ...cardF, number: fmtCard(e.target.value) }); setErrors({ ...errors, number: undefined }); }} error={errors.number} placeholder="4242 4242 4242 4242" autoComplete="cc-number" />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Expiry" inputMode="numeric" value={cardF.expiry} onChange={(e) => { setCardF({ ...cardF, expiry: fmtExp(e.target.value) }); setErrors({ ...errors, expiry: undefined }); }} error={errors.expiry} placeholder="MM / YY" autoComplete="cc-exp" />
              <Input label="CVC" inputMode="numeric" value={cardF.cvc} onChange={(e) => { setCardF({ ...cardF, cvc: e.target.value.replace(/\D/g, "").slice(0, 4) }); setErrors({ ...errors, cvc: undefined }); }} error={errors.cvc} autoComplete="cc-csc" />
            </div>
          </div>
        ) : <p className="text-sm text-fg-dim">Your {s.card?.brand} ending in {s.card?.last4} will be used.</p>}
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setTarget(null)} disabled={busy}>Cancel</Button><Button loading={busy} onClick={confirm}>Confirm change</Button></div>
      </Modal>
      <Modal open={cancel} onClose={() => setCancel(false)} title="Cancel subscription?" description="You'll keep access until the end of the current billing period.">
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setCancel(false)}>Keep plan</Button><Button variant="danger" onClick={() => { sub.update((x) => ({ ...x, status: "canceled" })); setCancel(false); toast("Subscription canceled"); if (user) void logActivity(user.id, "Canceled subscription"); }}>Cancel subscription</Button></div>
      </Modal>
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function AccountPage() {
  const [tab, setTab] = useState<Tab>("profile");
  useEffect(() => { const t = new URLSearchParams(window.location.search).get("tab"); if (t === "profile" || t === "settings" || t === "subscription") setTab(t); }, []);
  const change = useCallback((t: Tab) => { setTab(t); window.history.replaceState(null, "", `/account?tab=${t}`); }, []);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Account" subtitle="Manage your profile, preferences and subscription."
        actions={<Segmented id="acc" value={tab} onChange={change} options={[
          { value: "profile", label: <span className="flex items-center gap-1.5"><UserIcon className="h-3.5 w-3.5" />Profile</span> },
          { value: "settings", label: <span className="flex items-center gap-1.5"><SettingsIcon className="h-3.5 w-3.5" />Settings</span> },
          { value: "subscription", label: <span className="flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" />Subscription</span> }]} />} />
      {tab === "profile" && <ProfileTab />}{tab === "settings" && <SettingsTab />}{tab === "subscription" && <SubscriptionTab />}
    </div>
  );
}
