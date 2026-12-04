"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Input, Modal, Select, Textarea } from "@/components/ui";
import { submitLead } from "@/lib/db";
import { hasErrors, validateLead, type Errors } from "@/lib/validators";

export function DemoModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [f, setF] = useState({ name: "", email: "", company: "", team_size: "11-50", message: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [fail, setFail] = useState("");
  const set = (k: keyof typeof f) => (v: string) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const close = () => { onClose(); setTimeout(() => { setDone(false); setF({ name: "", email: "", company: "", team_size: "11-50", message: "" }); setFail(""); }, 300); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = validateLead(f); setErrors(er);
    if (hasErrors(er)) return;
    setBusy(true); setFail("");
    try { await submitLead(f); setDone(true); }
    catch (x) { setFail(x instanceof Error ? x.message : "Could not send your request."); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={close} title={done ? "Request received" : "Book a demo"} description={done ? undefined : "See NEXORA on your own metrics. We reply within one business day."}>
      {done ? (
        <div className="py-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-pos" />
          <p className="mt-4 text-sm text-fg-dim">Thanks {f.name.split(" ")[0]} — a member of our team will reach out at <span className="text-fg">{f.email}</span>.</p>
          <Button className="mt-6" variant="secondary" onClick={close}>Close</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Full name" value={f.name} onChange={(e) => set("name")(e.target.value)} error={errors.name} autoComplete="name" />
            <Input label="Work email" type="email" value={f.email} onChange={(e) => set("email")(e.target.value)} error={errors.email} autoComplete="email" />
            <Input label="Company" value={f.company} onChange={(e) => set("company")(e.target.value)} autoComplete="organization" />
            <Select label="Team size" value={f.team_size} onChange={set("team_size")} options={["1-10", "11-50", "51-200", "201-1000", "1000+"].map((v) => ({ value: v, label: v }))} />
          </div>
          <Textarea label="What would you like to see?" value={f.message} onChange={(e) => set("message")(e.target.value)} error={errors.message} placeholder="Forecasting, churn analysis, board reporting…" />
          {fail && <p className="text-sm text-neg" role="alert">{fail}</p>}
          <Button type="submit" size="lg" loading={busy} className="w-full">Request demo</Button>
        </form>
      )}
    </Modal>
  );
}
