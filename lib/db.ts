import { hasSupabase, supabase } from "./supabase";

/**
 * Document store used by every feature (settings, layout, conversations, reports,
 * subscription, activity, usage). Backed by Supabase (`user_documents` with RLS)
 * when configured, otherwise by localStorage so the product works out of the box.
 */
export interface Store {
  get<T>(key: string, fallback: T): Promise<T>;
  set<T>(key: string, value: T): Promise<void>;
  clear(): Promise<void>;
}

const ls = {
  read(k: string): string | null { try { return window.localStorage.getItem(k); } catch { return null; } },
  write(k: string, v: string) { try { window.localStorage.setItem(k, v); } catch { throw new Error("Browser storage is full or unavailable."); } },
  remove(k: string) { try { window.localStorage.removeItem(k); } catch { /* ignore */ } },
};
export const localStore = ls;

export function getStore(userId: string): Store {
  if (hasSupabase && !userId.startsWith("local_")) {
    return {
      async get<T>(key: string, fallback: T) {
        const { data, error } = await supabase().from("user_documents").select("value").eq("user_id", userId).eq("key", key).maybeSingle();
        if (error) throw new Error(error.message);
        return (data?.value as T | undefined) ?? fallback;
      },
      async set<T>(key: string, value: T) {
        const { error } = await supabase().from("user_documents").upsert({ user_id: userId, key, value }, { onConflict: "user_id,key" });
        if (error) throw new Error(error.message);
      },
      async clear() {
        const { error } = await supabase().from("user_documents").delete().eq("user_id", userId);
        if (error) throw new Error(error.message);
      },
    };
  }
  const k = (key: string) => `nexora:${userId}:${key}`;
  return {
    async get<T>(key: string, fallback: T) {
      const raw = ls.read(k(key));
      if (raw == null) return fallback;
      try { return (JSON.parse(raw) as T | null) ?? fallback; } catch { return fallback; }
    },
    async set<T>(key: string, value: T) { ls.write(k(key), JSON.stringify(value)); },
    async clear() {
      try {
        const prefix = `nexora:${userId}:`;
        Object.keys(window.localStorage).filter((x) => x.startsWith(prefix)).forEach((x) => window.localStorage.removeItem(x));
      } catch { /* ignore */ }
    },
  };
}

export interface Lead { name: string; email: string; company: string; team_size: string; message: string }

export async function submitLead(lead: Lead) {
  if (hasSupabase) {
    const { error } = await supabase().from("leads").insert(lead);
    if (error) throw new Error(error.message);
    return;
  }
  const list = JSON.parse(ls.read("nexora:leads") ?? "[]") as unknown[];
  list.push({ ...lead, created_at: new Date().toISOString() });
  ls.write("nexora:leads", JSON.stringify(list));
}
