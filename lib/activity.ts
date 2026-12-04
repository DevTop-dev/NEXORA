import { getStore } from "./db";
import { uid } from "./utils";

export interface Activity { id: string; kind: "user"; text: string; at: string }
export interface Usage { month: string; aiQueries: number }

const monthKey = () => new Date().toISOString().slice(0, 7);

export async function logActivity(userId: string, text: string) {
  try {
    const s = getStore(userId);
    const list = await s.get<Activity[]>("activity", []);
    await s.set("activity", [{ id: uid("act"), kind: "user" as const, text, at: new Date().toISOString() }, ...list].slice(0, 40));
    window.dispatchEvent(new Event("nexora:activity"));
  } catch { /* activity logging must never break a user action */ }
}

export async function bumpUsage(userId: string) {
  try {
    const s = getStore(userId);
    const u = await s.get<Usage>("usage", { month: monthKey(), aiQueries: 0 });
    const next = u.month === monthKey() ? { ...u, aiQueries: u.aiQueries + 1 } : { month: monthKey(), aiQueries: 1 };
    await s.set("usage", next);
  } catch { /* ignore */ }
}
