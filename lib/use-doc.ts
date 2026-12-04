"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./auth";
import { getStore } from "./db";

/** Persistent per-user document with optimistic updates and debounced writes. */
export function useDoc<T>(key: string, fallback: T) {
  const { user } = useAuth();
  const store = useMemo(() => (user ? getStore(user.id) : null), [user]);
  const fb = useRef(fallback);
  const ref = useRef<T>(fallback);
  const [value, setValue] = useState<T>(fallback);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    let alive = true;
    if (!store) { setLoading(false); return; }
    setLoading(true);
    store.get<T>(key, fb.current)
      .then((v) => { if (alive) { ref.current = v; setValue(v); setError(null); } })
      .catch((e: Error) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [store, key]);

  const flush = useCallback(async () => {
    if (!store || !dirty.current) return;
    dirty.current = false;
    try { await store.set(key, ref.current); setError(null); } catch (e) { setError(e instanceof Error ? e.message : "Could not save."); }
  }, [store, key]);

  const update = useCallback((next: T | ((p: T) => T)) => {
    const v = typeof next === "function" ? (next as (p: T) => T)(ref.current) : next;
    ref.current = v; dirty.current = true; setValue(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 300);
  }, [flush]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); void flush(); }, [flush]);

  return { value, update, loading, error, flush };
}
