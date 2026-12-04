"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { hasSupabase, supabase } from "./supabase";
import { getStore, localStore } from "./db";
import { uid } from "./utils";

export interface User { id: string; email: string; name: string; company: string; role: string; createdAt: string }
export interface ProfileInput { name: string; company: string; role: string }

interface AuthCtx {
  user: User | null;
  loading: boolean;
  mode: "supabase" | "local";
  signIn(email: string, password: string): Promise<{ error?: string }>;
  signUp(input: ProfileInput & { email: string; password: string }): Promise<{ error?: string; needsConfirmation?: boolean }>;
  signOut(): Promise<void>;
  updateProfile(input: ProfileInput): Promise<{ error?: string }>;
  updatePassword(current: string, next: string): Promise<{ error?: string }>;
  deleteAccount(): Promise<{ error?: string }>;
}

const Ctx = createContext<AuthCtx | null>(null);
export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
};

/* ---------- local (demo) accounts ---------- */
interface LocalAccount extends User { salt: string; hash: string }
const ACCOUNTS = "nexora:accounts";
const SESSION = "nexora:session";
const readAccounts = (): LocalAccount[] => { try { return JSON.parse(localStore.read(ACCOUNTS) ?? "[]"); } catch { return []; } };
const writeAccounts = (a: LocalAccount[]) => localStore.write(ACCOUNTS, JSON.stringify(a));
const publicUser = ({ salt: _s, hash: _h, ...u }: LocalAccount): User => u;

async function pbkdf2(password: string, salt: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 120000, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const fromSupabase = (u: { id: string; email?: string; created_at?: string; user_metadata?: Record<string, unknown> }): User => ({
  id: u.id,
  email: u.email ?? "",
  name: String(u.user_metadata?.name ?? u.email?.split("@")[0] ?? "Member"),
  company: String(u.user_metadata?.company ?? ""),
  role: String(u.user_metadata?.role ?? ""),
  createdAt: u.created_at ?? new Date().toISOString(),
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const mode = hasSupabase ? "supabase" : "local";

  useEffect(() => {
    if (hasSupabase) {
      const sb = supabase();
      sb.auth.getSession().then(({ data }) => { setUser(data.session ? fromSupabase(data.session.user) : null); setLoading(false); });
      const { data: sub } = sb.auth.onAuthStateChange((_e, session) => setUser(session ? fromSupabase(session.user) : null));
      return () => sub.subscription.unsubscribe();
    }
    const id = localStore.read(SESSION);
    const acc = readAccounts().find((a) => a.id === id);
    setUser(acc ? publicUser(acc) : null);
    setLoading(false);
  }, []);

  const signIn: AuthCtx["signIn"] = useCallback(async (email, password) => {
    try {
      if (hasSupabase) {
        const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
        return error ? { error: error.message } : {};
      }
      const acc = readAccounts().find((a) => a.email === email.trim().toLowerCase());
      if (!acc || (await pbkdf2(password, acc.salt)) !== acc.hash) return { error: "Incorrect email or password." };
      localStore.write(SESSION, acc.id);
      setUser(publicUser(acc));
      return {};
    } catch (e) { return { error: e instanceof Error ? e.message : "Something went wrong. Please try again." }; }
  }, []);

  const signUp: AuthCtx["signUp"] = useCallback(async (input) => {
    try {
      const email = input.email.trim().toLowerCase();
      if (hasSupabase) {
        const { data, error } = await supabase().auth.signUp({
          email, password: input.password,
          options: { data: { name: input.name.trim(), company: input.company.trim(), role: input.role } },
        });
        if (error) return { error: error.message };
        return { needsConfirmation: !data.session };
      }
      const list = readAccounts();
      if (list.some((a) => a.email === email)) return { error: "An account with this email already exists." };
      const salt = uid("salt");
      const acc: LocalAccount = {
        id: uid("local"), email, name: input.name.trim(), company: input.company.trim(), role: input.role,
        createdAt: new Date().toISOString(), salt, hash: await pbkdf2(input.password, salt),
      };
      writeAccounts([...list, acc]);
      localStore.write(SESSION, acc.id);
      setUser(publicUser(acc));
      return {};
    } catch (e) { return { error: e instanceof Error ? e.message : "Something went wrong. Please try again." }; }
  }, []);

  const signOut = useCallback(async () => {
    if (hasSupabase) await supabase().auth.signOut();
    else { localStore.remove(SESSION); setUser(null); }
  }, []);

  const updateProfile: AuthCtx["updateProfile"] = useCallback(async (input) => {
    try {
      if (hasSupabase) {
        const { data, error } = await supabase().auth.updateUser({ data: { ...input } });
        if (error) return { error: error.message };
        if (data.user) setUser(fromSupabase(data.user));
        return {};
      }
      const list = readAccounts();
      const i = list.findIndex((a) => a.id === user?.id);
      if (i < 0) return { error: "Account not found." };
      list[i] = { ...list[i], ...input, name: input.name.trim(), company: input.company.trim() };
      writeAccounts(list);
      setUser(publicUser(list[i]));
      return {};
    } catch (e) { return { error: e instanceof Error ? e.message : "Could not update profile." }; }
  }, [user?.id]);

  const updatePassword: AuthCtx["updatePassword"] = useCallback(async (current, next) => {
    try {
      if (hasSupabase) {
        const sb = supabase();
        const verify = await sb.auth.signInWithPassword({ email: user?.email ?? "", password: current });
        if (verify.error) return { error: "Current password is incorrect." };
        const { error } = await sb.auth.updateUser({ password: next });
        return error ? { error: error.message } : {};
      }
      const list = readAccounts();
      const i = list.findIndex((a) => a.id === user?.id);
      if (i < 0) return { error: "Account not found." };
      if ((await pbkdf2(current, list[i].salt)) !== list[i].hash) return { error: "Current password is incorrect." };
      const salt = uid("salt");
      list[i] = { ...list[i], salt, hash: await pbkdf2(next, salt) };
      writeAccounts(list);
      return {};
    } catch (e) { return { error: e instanceof Error ? e.message : "Could not update password." }; }
  }, [user?.id, user?.email]);

  const deleteAccount: AuthCtx["deleteAccount"] = useCallback(async () => {
    if (!user) return {};
    try {
      if (hasSupabase) {
        const { error } = await supabase().rpc("delete_my_data");
        if (error) return { error: error.message };
        await supabase().auth.signOut();
        return {};
      }
      await getStore(user.id).clear();
      writeAccounts(readAccounts().filter((a) => a.id !== user.id));
      localStore.remove(SESSION);
      setUser(null);
      return {};
    } catch (e) { return { error: e instanceof Error ? e.message : "Could not delete account." }; }
  }, [user]);

  const value = useMemo(() => ({ user, loading, mode, signIn, signUp, signOut, updateProfile, updatePassword, deleteAccount }) as AuthCtx,
    [user, loading, mode, signIn, signUp, signOut, updateProfile, updatePassword, deleteAccount]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
