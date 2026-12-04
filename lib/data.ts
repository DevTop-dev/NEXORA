/**
 * NEXORA demo dataset.
 * A deterministic, seeded 730-day business model (revenue by channel and region,
 * customers, churn and the acquisition funnel). Values depend only on the calendar
 * date, so the numbers are stable between reloads and consistent across every
 * screen. Swap `getDataset()` for a warehouse query to go to production.
 */

export const CHANNELS = ["Enterprise", "Mid-market", "Self-serve", "Partners"] as const;
export const REGIONS = ["North America", "Europe", "APAC", "LATAM", "MEA"] as const;
export type Channel = (typeof CHANNELS)[number];
export type Region = (typeof REGIONS)[number];

/** Categorical series colours (validated for dark surfaces, in fixed order). */
export const SERIES_COLORS = ["#338ced", "#e76624", "#00a888", "#9887ef"] as const;
export const channelColor = (c: Channel) => SERIES_COLORS[CHANNELS.indexOf(c)];

export interface Day {
  date: string; // YYYY-MM-DD (UTC)
  t: number;
  revenue: number;
  ch: Record<Channel, number>;
  rg: Record<Region, number>;
  newCustomers: number;
  churned: number;
  active: number;
  visitors: number;
  signups: number;
  activated: number;
  trials: number;
  paid: number;
}

const DAY = 86400000;
const hash = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
export const monthLabel = (dt: Date) => `${dt.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} ’${String(dt.getUTCFullYear()).slice(2)}`;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

let cache: { key: string; days: Day[] } | null = null;

export function getDataset(): Day[] {
  const end = Math.floor(Date.now() / DAY) * DAY;
  const key = String(end);
  if (cache?.key === key) return cache.days;
  const N = 730;
  const days: Day[] = [];
  let active = 1840;
  for (let i = 0; i < N; i++) {
    const ms = end - (N - 1 - i) * DAY;
    const d = Math.floor(ms / DAY);
    const dow = new Date(ms).getUTCDay();
    const growth = Math.exp(0.00082 * i);
    const season = 1 + 0.07 * Math.sin((2 * Math.PI * ((d % 365) - 40)) / 365);
    const week = [0.74, 1.02, 1.06, 1.05, 1.03, 0.98, 0.8][dow];
    const noise = 0.93 + hash(d * 7 + 1) * 0.14;
    // campaign spikes & a dip, deterministic by absolute day
    const ev = d % 97 === 11 ? 1.22 : d % 131 === 40 ? 0.84 : 1;
    const revenue = 41500 * growth * season * week * noise * ev;

    const drift = i / N;
    const raw = [0.43 - 0.05 * drift, 0.26 + 0.005 * drift, 0.19 + 0.045 * drift, 0.12 + 0.002 * drift].map(
      (s, k) => s * (0.96 + hash(d * 13 + k) * 0.08)
    );
    const sum = raw.reduce((a, b) => a + b, 0);
    const ch = {} as Record<Channel, number>;
    CHANNELS.forEach((c, k) => (ch[c] = Math.round((revenue * raw[k]) / sum)));

    const rr = [0.41 - 0.02 * drift, 0.27, 0.19 + 0.02 * drift, 0.08, 0.05].map((s, k) => s * (0.95 + hash(d * 17 + k) * 0.1));
    const rs = rr.reduce((a, b) => a + b, 0);
    const rg = {} as Record<Region, number>;
    REGIONS.forEach((r, k) => (rg[r] = Math.round((revenue * rr[k]) / rs)));

    const newCustomers = Math.max(1, Math.round(10.5 * growth * (0.55 + hash(d * 3 + 9) * 0.9) * (week > 0.9 ? 1 : 0.7)));
    const churned = Math.round(active * 0.0004 * (0.5 + hash(d * 5 + 2) * 1.0));
    active = active + newCustomers - churned;
    const paid = newCustomers;
    const trials = Math.round(paid / (0.3 + hash(d + 5) * 0.03));
    const activated = Math.round(trials / (0.52 + hash(d + 6) * 0.04));
    const signups = Math.round(activated / (0.58 + hash(d + 7) * 0.04));
    const visitors = Math.round(signups / (0.045 + hash(d + 8) * 0.006));
    days.push({ date: iso(ms), t: ms, revenue: Math.round(revenue), ch, rg, newCustomers, churned, active, visitors, signups, activated, trials, paid });
  }
  cache = { key, days };
  return days;
}

export type RangeKey = "7d" | "30d" | "90d" | "12m" | "24m";
export const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "7d", label: "7D", days: 7 },
  { key: "30d", label: "30D", days: 30 },
  { key: "90d", label: "90D", days: 90 },
  { key: "12m", label: "12M", days: 365 },
  { key: "24m", label: "24M", days: 730 },
];
export const rangeDays = (k: RangeKey) => RANGES.find((r) => r.key === k)!.days;

export function slice(ds: Day[], range: RangeKey) {
  const n = rangeDays(range);
  const cur = ds.slice(ds.length - n);
  const prev = ds.slice(Math.max(0, ds.length - 2 * n), ds.length - n);
  return { cur, prev };
}

export interface Summary {
  revenue: number; mrr: number; active: number; newCustomers: number; churned: number;
  churnRate: number; arpu: number; nrr: number; visitors: number; conversion: number;
}

export function summarize(days: Day[], all: Day[] = days): Summary {
  if (!days.length) return { revenue: 0, mrr: 0, active: 0, newCustomers: 0, churned: 0, churnRate: 0, arpu: 0, nrr: 0, visitors: 0, conversion: 0 };
  const revenue = days.reduce((a, d) => a + d.revenue, 0);
  const newCustomers = days.reduce((a, d) => a + d.newCustomers, 0);
  const churned = days.reduce((a, d) => a + d.churned, 0);
  const visitors = days.reduce((a, d) => a + d.visitors, 0);
  const active = days[days.length - 1].active;
  const avgActive = days.reduce((a, d) => a + d.active, 0) / days.length;
  const lastIdx = all.findIndex((d) => d.date === days[days.length - 1].date);
  const trail = all.slice(Math.max(0, lastIdx - 29), lastIdx + 1);
  const mrr = (trail.reduce((a, d) => a + d.revenue, 0) / trail.length) * 30 * 0.78;
  const churnRate = (churned / avgActive) * (30 / days.length) * 100;
  const arpu = revenue / days.length * 30 / avgActive;
  const expansion = 4.2 + 0.9 * Math.sin(lastIdx / 41);
  const nrr = 100 + expansion - churnRate * 0.55;
  return { revenue, mrr, active, newCustomers, churned, churnRate, arpu, nrr, visitors, conversion: (newCustomers / Math.max(1, visitors)) * 100 };
}

export const pctChange = (cur: number, prev: number) => (prev === 0 ? 0 : ((cur - prev) / Math.abs(prev)) * 100);

export interface Bucket {
  label: string; date: string; revenue: number; newCustomers: number; churned: number; active: number; visitors: number;
  ch: Record<Channel, number>; rg: Record<Region, number>;
}

/** Aggregates days into daily / weekly / monthly buckets depending on length. */
export function bucketize(days: Day[], mode?: "day" | "week" | "month"): Bucket[] {
  const m = mode ?? (days.length <= 100 ? "day" : days.length <= 400 ? "week" : "month");
  const keyOf = (d: Day) => {
    if (m === "day") return d.date;
    if (m === "month") return d.date.slice(0, 7);
    const idx = Math.floor((d.t - days[0].t) / DAY / 7);
    return `w${idx}`;
  };
  const groups = new Map<string, Day[]>();
  for (const d of days) {
    const k = keyOf(d);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(d);
  }
  const out: Bucket[] = [];
  groups.forEach((g) => {
    const first = g[0];
    const dt = new Date(first.t);
    const label =
      m === "month"
        ? monthLabel(dt)
        : dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    const ch = {} as Record<Channel, number>; CHANNELS.forEach((c) => (ch[c] = g.reduce((a, d) => a + d.ch[c], 0)));
    const rg = {} as Record<Region, number>; REGIONS.forEach((r) => (rg[r] = g.reduce((a, d) => a + d.rg[r], 0)));
    out.push({
      label, date: first.date,
      revenue: g.reduce((a, d) => a + d.revenue, 0),
      newCustomers: g.reduce((a, d) => a + d.newCustomers, 0),
      churned: g.reduce((a, d) => a + d.churned, 0),
      active: g[g.length - 1].active,
      visitors: g.reduce((a, d) => a + d.visitors, 0),
      ch, rg,
    });
  });
  return out;
}

export const monthly = (ds: Day[]) => bucketize(ds, "month");

/** Retention matrix: 8 monthly cohorts x 12 months. Deterministic. */
export function cohortMatrix() {
  const cohorts: { label: string; size: number; values: (number | null)[] }[] = [];
  const now = new Date();
  for (let c = 7; c >= 0; c--) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - c - 1, 1));
    const label = monthLabel(dt);
    const seed = dt.getUTCFullYear() * 12 + dt.getUTCMonth();
    const quality = 0.9 + hash(seed) * 0.08 + (7 - c) * 0.002;
    const size = Math.round(280 + hash(seed + 3) * 120);
    const values: (number | null)[] = [];
    for (let m = 0; m < 12; m++) {
      const base = 100 * Math.pow(quality, m * 0.72) * (0.985 + hash(seed * 31 + m) * 0.03);
      values.push(m === 0 ? 100 : Math.round(base * 10) / 10);
    }
    // blank the future months for newer cohorts
    const monthsOld = c + 1;
    cohorts.push({ label, size, values: values.map((v, i) => (i <= monthsOld ? v : null)) });
  }
  return cohorts;
}

export function funnel(days: Day[]) {
  const s = (k: keyof Day) => days.reduce((a, d) => a + (d[k] as number), 0);
  const steps = [
    { name: "Visitors", value: s("visitors") },
    { name: "Sign-ups", value: s("signups") },
    { name: "Activated", value: s("activated") },
    { name: "Trials", value: s("trials") },
    { name: "Paying", value: s("paid") },
  ];
  return steps.map((st, i) => ({ ...st, rate: i === 0 ? 100 : (st.value / steps[i - 1].value) * 100, overall: (st.value / steps[0].value) * 100 }));
}

/** Linear trend + seasonal projection on monthly revenue with a confidence band. */
export function forecastRevenue(ds: Day[], horizon = 3) {
  const m = monthly(ds).slice(0, -1); // drop the partial current month
  const last = m.slice(-12);
  const n = last.length;
  const xs = last.map((_, i) => i), ys = last.map((p) => p.revenue);
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const icpt = my - slope * mx;
  const resid = Math.sqrt(ys.reduce((a, y, i) => a + (y - (icpt + slope * i)) ** 2, 0) / Math.max(1, n - 2));
  const out = last.map((p, i) => ({ label: p.label, actual: p.revenue, forecast: null as number | null, lo: null as number | null, hi: null as number | null, fit: icpt + slope * i }));
  const lastDate = new Date(last[n - 1].date + "T00:00:00Z");
  for (let k = 1; k <= horizon; k++) {
    const v = icpt + slope * (n - 1 + k);
    const dt = new Date(Date.UTC(lastDate.getUTCFullYear(), lastDate.getUTCMonth() + k, 1));
    out.push({ label: monthLabel(dt), actual: null as unknown as number, forecast: v, lo: v - 1.28 * resid * Math.sqrt(k), hi: v + 1.28 * resid * Math.sqrt(k), fit: v });
  }
  // connect actual line to forecast
  out[n - 1].forecast = out[n - 1].actual;
  return { points: out, slope, resid };
}

/** Z-score anomaly detection on a weekday-aware trailing 8-week baseline. */
export function detectAnomalies(days: Day[], lookback = 60) {
  const res: { date: string; value: number; expected: number; z: number }[] = [];
  const start = Math.max(56, days.length - lookback);
  for (let i = start; i < days.length; i++) {
    const base = days.slice(i - 56, i).filter((d) => new Date(d.t).getUTCDay() === new Date(days[i].t).getUTCDay());
    if (base.length < 6) continue;
    const mean = base.reduce((a, d) => a + d.revenue, 0) / base.length;
    const sd = Math.sqrt(base.reduce((a, d) => a + (d.revenue - mean) ** 2, 0) / base.length) || 1;
    const z = (days[i].revenue - mean) / sd;
    if (Math.abs(z) >= 3) res.push({ date: days[i].date, value: days[i].revenue, expected: mean, z });
  }
  return res;
}

export function weekdayProfile(days: Day[]) {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const acc = names.map(() => ({ sum: 0, n: 0 }));
  days.forEach((d) => { const w = new Date(d.t).getUTCDay(); acc[w].sum += d.revenue; acc[w].n++; });
  return names.map((name, i) => ({ name, avg: acc[i].n ? acc[i].sum / acc[i].n : 0 }));
}

export function channelTotals(days: Day[]) {
  return CHANNELS.map((c) => ({ name: c, value: days.reduce((a, d) => a + d.ch[c], 0) }));
}
export function regionTotals(days: Day[]) {
  return REGIONS.map((r) => ({ name: r, value: days.reduce((a, d) => a + d.rg[r], 0) })).sort((a, b) => b.value - a.value);
}

/* ---------- Activity feed ---------- */
export interface FeedEvent { id: string; kind: "deal" | "payment" | "churn" | "anomaly" | "milestone" | "user"; text: string; at: string; amount?: number }
const COMPANIES = ["Halcyon Freight", "Orbis Capital", "Meridian Labs", "Kestrel Mobility", "Ardent Retail", "Lumen Health", "Northgate Energy", "Atlas Foods", "Vantage Cloud", "Fjord Logistics", "Solace Bank", "Polar Media"];
export function makeEvent(seed: number, minutesAgo = 0): FeedEvent {
  const r = hash(seed);
  const co = COMPANIES[Math.floor(hash(seed + 1) * COMPANIES.length)];
  const at = new Date(Date.now() - minutesAgo * 60000).toISOString();
  const amount = Math.round((2 + hash(seed + 2) * 46) * 1000);
  if (r < 0.34) return { id: `e${seed}`, kind: "deal", text: `${co} signed an annual contract`, amount, at };
  if (r < 0.64) return { id: `e${seed}`, kind: "payment", text: `Payment received from ${co}`, amount: Math.round(amount / 3), at };
  if (r < 0.78) return { id: `e${seed}`, kind: "churn", text: `${co} downgraded to a lower tier`, amount: -Math.round(amount / 5), at };
  if (r < 0.9) return { id: `e${seed}`, kind: "anomaly", text: `Traffic anomaly detected in ${["Europe", "APAC", "North America"][Math.floor(hash(seed + 4) * 3)]}`, at };
  return { id: `e${seed}`, kind: "milestone", text: `${co} reached 100% seat adoption`, at };
}
export const seedFeed = (n = 10): FeedEvent[] => Array.from({ length: n }, (_, i) => makeEvent(1000 + i * 7, i * 23 + 3));
