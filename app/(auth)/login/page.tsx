"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Lock, Mail } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { hasErrors, validateLogin, type Errors } from "@/lib/validators";

const safeNext = () => {
  const n = new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
};

export default function LoginPage() {
  const { signIn, user, loading, mode } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!loading && user) router.replace(safeNext()); }, [user, loading, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = validateLogin(f); setErrors(er); setFormError("");
    if (hasErrors(er)) return;
    setBusy(true);
    const r = await signIn(f.email, f.password);
    setBusy(false);
    if (r.error) setFormError(r.error); else router.replace(safeNext());
  };

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
      <h1 className="text-[28px] font-medium tracking-tight">Welcome back</h1>
      <p className="mt-2 text-sm text-fg-mute">Sign in to your NEXORA workspace.</p>
      <form onSubmit={submit} noValidate className="mt-9 space-y-4">
        <Input label="Work email" type="email" autoComplete="email" icon={<Mail className="h-4 w-4" />} value={f.email} onChange={(e) => { setF({ ...f, email: e.target.value }); setErrors({ ...errors, email: undefined }); }} error={errors.email} placeholder="you@company.com" />
        <Input label="Password" type="password" autoComplete="current-password" icon={<Lock className="h-4 w-4" />} value={f.password} onChange={(e) => { setF({ ...f, password: e.target.value }); setErrors({ ...errors, password: undefined }); }} error={errors.password} placeholder="••••••••" />
        {formError && <p role="alert" className="rounded-lg border border-neg/25 bg-neg/[0.07] px-3 py-2.5 text-[13px] text-neg">{formError}</p>}
        <Button type="submit" size="lg" loading={busy} className="w-full">Sign in</Button>
      </form>
      <p className="mt-7 text-center text-sm text-fg-mute">New to NEXORA? <Link href="/register" className="text-fg underline-offset-4 hover:underline">Create an account</Link></p>
      {mode === "local" && <p className="mt-8 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs leading-relaxed text-fg-mute">Demo mode: accounts are stored in this browser. Add Supabase keys to switch to cloud authentication.</p>}
    </motion.div>
  );
}
