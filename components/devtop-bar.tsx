"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { Button, Input, Modal } from "@/components/ui";
import { useToast } from "@/components/toast";
import { localStore } from "@/lib/db";

const DEVTOP_URL = "https://devtopmainsite.vercel.app/";
const POSTED_KEY = "nexora:devtop-posted";

export function DevTopBar() {
  const [reveal, setReveal] = useState(false);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (localStore.read(POSTED_KEY)) { setErr("This site has already been posted to DevTop."); return; }
    if (!code.trim()) { setErr("Enter the admin code."); return; }
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/devtop/post", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, site: { name: "NEXORA", url: window.location.origin, description: "AI-powered business intelligence platform." } }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setErr(j.error ?? "Could not post the site."); return; }
      localStore.write(POSTED_KEY, new Date().toISOString());
      setOpen(false); setCode(""); setReveal(false);
      toast("Posted to DevTop", { body: "NEXORA is now published on the DevTop main site." });
    } catch { setErr("Network error. Please try again."); }
    finally { setBusy(false); }
  };

  return (
    <>
      <div className="no-print border-t border-white/[0.06] bg-black/60">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 text-xs text-fg-mute sm:px-8">
          <p className="font-mono tracking-wide">powered by <span className="text-fg-dim">DevTop</span></p>
          <div className="flex items-center gap-4">
            <a href={DEVTOP_URL} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 text-fg-dim transition hover:text-fg">
              Go to our page <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
            <AnimatePresence initial={false} mode="wait">
              {reveal ? (
                <motion.button key="post" initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} onClick={() => setOpen(true)} className="text-fg-dim transition hover:text-fg">Post</motion.button>
              ) : (
                <motion.button key="dash" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setReveal(true)} aria-label="Show more options" className="px-1 text-fg-faint transition hover:text-fg-dim">—</motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Post to DevTop" description="Enter the admin code to publish this site on the DevTop main site.">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input label="Admin code" type="password" value={code} onChange={(e) => setCode(e.target.value)} error={err} autoFocus autoComplete="off" />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy}>Publish</Button></div>
        </form>
      </Modal>
    </>
  );
}
