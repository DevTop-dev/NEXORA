"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { getStore, localStore } from "@/lib/db";
import { defaultSubscription, type PlanId, type Subscription } from "@/lib/plans";
import { AppShell } from "@/components/app/app-shell";
import { LogoMark } from "@/components/logo";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => { if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [user, loading, router, path]);

  // Ensure a subscription document exists for every account (created on first visit).
  useEffect(() => {
    if (!user) return;
    const s = getStore(user.id);
    s.get<Subscription | null>("subscription", null).then((sub) => {
      if (sub) return;
      const p = localStore.read("nexora:plan") as PlanId | null;
      return s.set("subscription", defaultSubscription(p && ["starter", "growth", "enterprise"].includes(p) ? p : "growth"));
    }).catch(() => undefined);
  }, [user]);

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex flex-col items-center gap-4"><LogoMark className="h-10 w-10 animate-pulse" /><p className="font-mono text-[11px] uppercase tracking-[0.18em] text-fg-mute">Loading workspace</p></div>
      </div>
    );
  }
  return <AppShell>{children}</AppShell>;
}
