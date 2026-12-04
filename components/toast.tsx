"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { uid } from "@/lib/utils";

type Kind = "success" | "error" | "info";
interface T { id: string; kind: Kind; title: string; body?: string }
const Ctx = createContext<{ toast: (title: string, o?: { kind?: Kind; body?: string }) => void } | null>(null);
export const useToast = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast outside provider");
  return c.toast;
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const dismiss = (id: string) => setItems((s) => s.filter((t) => t.id !== id));
  const toast = useCallback((title: string, o: { kind?: Kind; body?: string } = {}) => {
    const id = uid("t");
    setItems((s) => [...s.slice(-3), { id, kind: o.kind ?? "success", title, body: o.body }]);
    setTimeout(() => dismiss(id), 4200);
  }, []);
  const Icon = { success: CheckCircle2, error: AlertCircle, info: Info };
  const tone = { success: "text-pos", error: "text-neg", info: "text-fg-dim" };
  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-5 sm:items-end" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const I = Icon[t.kind];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="glass pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl p-3.5 shadow-lift" role="status">
                <I className={`mt-0.5 h-4 w-4 shrink-0 ${tone[t.kind]}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-fg">{t.title}</p>
                  {t.body && <p className="mt-0.5 text-xs text-fg-dim">{t.body}</p>}
                </div>
                <button onClick={() => dismiss(t.id)} className="text-fg-mute transition hover:text-fg" aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
