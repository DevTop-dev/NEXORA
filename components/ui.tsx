"use client";

import Link from "next/link";
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ChevronDown, Eye, EyeOff, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------------- Buttons ---------------- */
type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";
export const buttonClasses = (variant: Variant = "primary", size: Size = "md", extra?: string) =>
  cn(
    "group/btn relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium outline-none transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
    size === "sm" && "h-8 rounded-lg px-3 text-[13px]",
    size === "md" && "h-10 rounded-xl px-4 text-sm",
    size === "lg" && "h-12 rounded-xl px-6 text-[15px]",
    variant === "primary" && "bg-white text-black shadow-[0_0_0_1px_rgba(255,255,255,0.4),0_8px_30px_-8px_rgba(255,255,255,0.35)] hover:bg-[#f2f2f2] hover:shadow-[0_0_0_1px_rgba(255,255,255,0.6),0_14px_40px_-8px_rgba(255,255,255,0.5)] hover:-translate-y-px",
    variant === "secondary" && "border border-white/10 bg-white/[0.04] text-fg hover:border-white/20 hover:bg-white/[0.08]",
    variant === "ghost" && "text-fg-dim hover:bg-white/[0.06] hover:text-fg",
    variant === "danger" && "border border-neg/30 bg-neg/10 text-neg hover:bg-neg/20",
    extra
  );

interface BtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: Size; loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant, size, loading, className, children, disabled, ...p }, ref) {
  return (
    <button ref={ref} disabled={disabled || loading} className={buttonClasses(variant, size, className)} {...p}>
      {loading && <Loader2 className="h-4 w-4 animate-[spin_0.8s_linear_infinite]" />}
      {children}
    </button>
  );
});

export function ButtonLink({ href, variant, size, className, children, ...p }: { href: string; variant?: Variant; size?: Size; className?: string; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return <Link href={href} className={buttonClasses(variant, size, className)} {...p}>{children}</Link>;
}

/* ---------------- Inputs ---------------- */
interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> { label: string; error?: string; hint?: string; icon?: React.ReactNode }
export const Input = forwardRef<HTMLInputElement, FieldProps>(function Input({ label, error, hint, icon, className, type, id, ...p }, ref) {
  const auto = useId(); const fid = id ?? auto;
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  return (
    <div className="w-full">
      <label htmlFor={fid} className="mb-1.5 block text-[13px] font-medium text-fg-dim">{label}</label>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-mute">{icon}</span>}
        <input
          ref={ref} id={fid} type={isPw && show ? "text" : type}
          aria-invalid={!!error} aria-describedby={error ? `${fid}-e` : hint ? `${fid}-h` : undefined}
          className={cn(
            "h-11 w-full rounded-xl border bg-white/[0.03] px-3.5 text-sm text-fg placeholder:text-fg-faint outline-none transition-all duration-200",
            "hover:border-white/20 focus:border-white/40 focus:bg-white/[0.05] focus:shadow-[0_0_0_4px_rgba(255,255,255,0.05)]",
            error ? "border-neg/50" : "border-white/10", icon && "pl-10", isPw && "pr-11", className
          )}
          {...p}
        />
        {isPw && (
          <button type="button" tabIndex={-1} onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-mute transition hover:text-fg">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p id={`${fid}-e`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-1.5 overflow-hidden pt-1.5 text-xs text-neg" role="alert">
            <AlertCircle className="h-3 w-3" />{error}
          </motion.p>
        ) : hint ? <p id={`${fid}-h`} className="pt-1.5 text-xs text-fg-mute">{hint}</p> : null}
      </AnimatePresence>
    </div>
  );
});

export function Select({ label, value, onChange, options, error, className }: { label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; error?: string; className?: string }) {
  const id = useId();
  return (
    <div className={cn("w-full", className)}>
      {label && <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-fg-dim">{label}</label>}
      <div className="relative">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
          className={cn("h-11 w-full appearance-none rounded-xl border bg-white/[0.03] px-3.5 pr-9 text-sm text-fg outline-none transition-all hover:border-white/20 focus:border-white/40", error ? "border-neg/50" : "border-white/10")}>
          {options.map((o) => <option key={o.value} value={o.value} className="bg-ink-800">{o.label}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-mute" />
      </div>
      {error && <p className="flex items-center gap-1.5 pt-1.5 text-xs text-neg" role="alert"><AlertCircle className="h-3 w-3" />{error}</p>}
    </div>
  );
}

export function Textarea({ label, error, ...p }: { label: string; error?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="w-full">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-fg-dim">{label}</label>
      <textarea id={id} className={cn("min-h-[110px] w-full resize-y rounded-xl border bg-white/[0.03] px-3.5 py-3 text-sm text-fg placeholder:text-fg-faint outline-none transition-all hover:border-white/20 focus:border-white/40", error ? "border-neg/50" : "border-white/10")} {...p} />
      {error && <p className="flex items-center gap-1.5 pt-1.5 text-xs text-neg" role="alert"><AlertCircle className="h-3 w-3" />{error}</p>}
    </div>
  );
}

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <div><p className="text-sm font-medium text-fg">{label}</p>{description && <p className="mt-0.5 text-[13px] text-fg-mute">{description}</p>}</div>
      <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
        className={cn("relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-300", checked ? "border-white/60 bg-white" : "border-white/10 bg-white/[0.06]")}>
        <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 34 }} className={cn("absolute top-0.5 h-[18px] w-[18px] rounded-full", checked ? "right-0.5 bg-black" : "left-0.5 bg-fg-dim")} />
      </button>
    </div>
  );
}

/* ---------------- Surfaces ---------------- */
export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("surface", className)} {...p}>{children}</div>;
}

export function Spotlight({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className={cn("surface spot overflow-hidden", className)}
      onMouseMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        ref.current!.style.setProperty("--mx", `${e.clientX - r.left}px`);
        ref.current!.style.setProperty("--my", `${e.clientY - r.top}px`);
      }}>
      {children}
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "pos" | "neg" | "warn"; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
      tone === "neutral" && "border-white/10 bg-white/[0.04] text-fg-dim",
      tone === "pos" && "border-pos/25 bg-pos/10 text-pos", tone === "neg" && "border-neg/25 bg-neg/10 text-neg", tone === "warn" && "border-warn/25 bg-warn/10 text-warn", className)}>
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) { return <div className={cn("skeleton", className)} aria-hidden />; }

export function EmptyState({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
      <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-fg-dim">{icon}</div>
      <p className="text-sm font-medium text-fg">{title}</p>
      <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-fg-mute">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-neg/25 bg-neg/[0.06] p-4 text-sm">
      <p className="flex items-center gap-2 text-neg"><AlertCircle className="h-4 w-4" />{message}</p>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

/* ---------------- Segmented / Tabs ---------------- */
export function Segmented<T extends string>({ value, onChange, options, id, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; id: string; className?: string }) {
  return (
    <div role="tablist" className={cn("relative inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1", className)}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cn("relative z-10 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors", value === o.value ? "text-black" : "text-fg-dim hover:text-fg")}>
          {value === o.value && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 -z-10 rounded-lg bg-white" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, description, children, width = "max-w-lg" }: { open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div className="no-print fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div className="absolute inset-0 bg-black/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className={cn("glass relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl p-6 shadow-glow sm:rounded-2xl sm:p-7", width)} style={{ background: "rgba(12,12,15,0.92)" }}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><h2 className="text-lg font-medium tracking-tight">{title}</h2>{description && <p className="mt-1 text-[13px] text-fg-mute">{description}</p>}</div>
              <button onClick={onClose} aria-label="Close" className="-mr-1 grid h-8 w-8 place-items-center rounded-lg text-fg-mute transition hover:bg-white/[0.06] hover:text-fg"><X className="h-4 w-4" /></button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}
