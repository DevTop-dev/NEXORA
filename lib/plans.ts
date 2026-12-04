export type PlanId = "starter" | "growth" | "enterprise";
export interface Plan {
  id: PlanId; name: string; tagline: string; monthly: number | null; featured?: boolean; cta: string;
  limits: { seats: number; sources: number; queries: number };
  features: string[];
}

export const PLANS: Plan[] = [
  { id: "starter", name: "Starter", tagline: "For teams building their data foundation.", monthly: 49, cta: "Start free trial",
    limits: { seats: 3, sources: 5, queries: 200 },
    features: ["3 seats", "5 data sources", "Core dashboards", "200 AI queries / month", "Weekly digest", "Email support"] },
  { id: "growth", name: "Growth", tagline: "For companies that run on their numbers.", monthly: 199, featured: true, cta: "Start free trial",
    limits: { seats: 15, sources: 25, queries: 2500 },
    features: ["15 seats", "25 data sources", "Forecasting & anomaly alerts", "2,500 AI queries / month", "Custom widgets & reports", "Cohorts & funnels", "Priority support"] },
  { id: "enterprise", name: "Enterprise", tagline: "For organisations with serious governance.", monthly: null, cta: "Talk to sales",
    limits: { seats: 500, sources: 500, queries: 100000 },
    features: ["Unlimited seats", "Unlimited sources", "SSO / SAML & SCIM", "Private deployment options", "Audit logs & data residency", "Dedicated success engineer", "99.99% uptime SLA"] },
];

export const priceFor = (p: Plan, interval: "month" | "year") =>
  p.monthly === null ? null : interval === "year" ? Math.round(p.monthly * 0.8) : p.monthly;

export interface Invoice { id: string; date: string; amount: number; status: "Paid" | "Open"; plan: string; }
export interface Subscription {
  plan: PlanId; interval: "month" | "year"; status: "trialing" | "active" | "canceled";
  trialEndsAt: string | null; renewsAt: string; card: { brand: string; last4: string } | null; invoices: Invoice[];
}

export const defaultSubscription = (plan: PlanId = "growth"): Subscription => {
  const trial = new Date(Date.now() + 14 * 86400000).toISOString();
  return { plan, interval: "month", status: "trialing", trialEndsAt: trial, renewsAt: trial, card: null, invoices: [] };
};
