"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Building2, Lock, Mail, User as UserIcon, MailCheck } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ROLES, hasErrors, passwordStrength, validateRegister, type Errors } from "@/lib/validators";
import { localStore } from "@/lib/db";
import { cn } from "@/lib/utils";

export default function RegisterPage() {
  const { signUp, user, loading } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", company: "", role: ROLES[0], password: "", terms: false });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const str = passwordStrength(f.password);

  useEffect(() => {
    const plan = new URLSearchParams(window.location.search).get("plan");
    if (plan && ["starter", "growth", "enterprise"].includes(plan)) localStore.write("nexora:plan", plan);
  }, []);
  useEffect(() => { if (!loading && user) router.replace("/dashboard"); }, [user, loading, router]);

  const set = (k: keyof typeof f, v: string | boolean) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = validateRegister(f); setErrors(er); setFormError("");
    if (hasErrors(er)) return;
    setBusy(true);
    const r = await signUp({ name: f.name, email: f.email, company: f.company, role: f.role, password: f.password });
    setBusy(false);
    if (r.error) setFormError(r.error);
    else if (r.needsConfirmation) setConfirm(true);
    else router.replace("/dashboard");
  };

  if (confirm) return (
    <div className="text-center">
      <MailCheck className="mx-auto h-10 w-10 text-pos" />
      <h1 className="mt-5 text-2xl font-medium tracking-tight">Check your inbox</h1>
      <p className="mt-2 text-sm text-fg-mute">We sent a confirmation link to <span className="text-fg">{f.email}</span>. Open it to activate your workspace.</p>
      <Link href="/login" className="mt-8 inline-block text-sm text-fg underline-offset-4 hover:underline">Back to sign in</Link>
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
      <h1 className="text-[28px] font-medium tracking-tight">Create your workspace</h1>
      <p className="mt-2 text-sm text-fg-mute">14-day free trial. No credit card required.</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        <Input label="Full name" autoComplete="name" icon={<UserIcon className="h-4 w-4" />} value={f.name} onChange={(e) => set("name", e.target.value)} error={errors.name} />
        <Input label="Work email" type="email" autoComplete="email" icon={<Mail className="h-4 w-4" />} value={f.email} onChange={(e) => set("email", e.target.value)} error={errors.email} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Company" autoComplete="organization" icon={<Building2 className="h-4 w-4" />} value={f.company} onChange={(e) => set("company", e.target.value)} error={errors.company} />
          <Select label="Your role" value={f.role} onChange={(v) => set("role", v)} options={ROLES.map((r) => ({ value: r, label: r }))} />
        </div>
        <div>
          <Input label="Password" type="password" autoComplete="new-password" icon={<Lock className="h-4 w-4" />} value={f.password} onChange={(e) => set("password", e.target.value)} error={errors.password} />
          {f.password && (
            <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
              <div className="flex flex-1 gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-300", i < str.score ? (str.score < 2 ? "bg-neg" : str.score < 3 ? "bg-warn" : "bg-pos") : "bg-white/10")} />)}</div>
              <span className="w-16 text-right text-xs text-fg-mute">{str.label}</span>
            </div>
          )}
        </div>
        <div>
          <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed text-fg-mute">
            <input type="checkbox" checked={f.terms} onChange={(e) => set("terms", e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-white" />
            <span>I agree to the Terms of Service and Privacy Policy.</span>
          </label>
          {errors.terms && <p className="pt-1.5 text-xs text-neg" role="alert">{errors.terms}</p>}
        </div>
        {formError && <p role="alert" className="rounded-lg border border-neg/25 bg-neg/[0.07] px-3 py-2.5 text-[13px] text-neg">{formError}</p>}
        <Button type="submit" size="lg" loading={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-7 text-center text-sm text-fg-mute">Already have an account? <Link href="/login" className="text-fg underline-offset-4 hover:underline">Sign in</Link></p>
    </motion.div>
  );
}
