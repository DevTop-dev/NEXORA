# NEXORA — AI business intelligence platform

Next.js 15 (App Router) · TypeScript · Tailwind CSS · Framer Motion · Recharts · Supabase

## Run it

```bash
npm install
cp .env.example .env.local   # optional – see below
npm run dev                  # http://localhost:3000
```

With **no environment variables** NEXORA runs in *local demo mode*: accounts and all per-user data
(settings, dashboard layout, conversations, reports, subscription) are stored in the browser's
localStorage, so every feature works immediately.

## Connect Supabase (cloud auth + database)

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
2. Put the project URL and anon key in `.env.local`:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Restart. Registration/login now use Supabase Auth, and data is stored in `user_documents`
   (protected by row-level security) and `leads` (demo requests).

## Structure

| Path | What |
|---|---|
| `app/(marketing)` | Landing page: hero, interactive preview, features, how it works, live "Ask" demo, pricing, testimonials, FAQ |
| `app/(auth)` | Login and registration with validation and password strength |
| `app/(app)/dashboard` | Customizable widget dashboard (reorder / resize / hide, live data, quarterly target) |
| `app/(app)/intelligence` | AI assistant, saved conversations, report generator and library |
| `app/(app)/analytics` | Period comparison, segments, history with zoom, YoY, cohorts, funnel, CSV/JSON/PDF export |
| `app/(app)/account` | Profile, settings, password, subscription, invoices, danger zone |
| `lib/data.ts` | Seeded 24-month business dataset (replace `getDataset()` with your warehouse) |
| `lib/ai.ts` | Analysis engine: intent routing, forecasting, anomaly detection, insights, reports |
| `lib/db.ts`, `lib/auth.tsx` | Storage and auth with Supabase or local fallback |

## Notes

- The dataset is **synthetic and deterministic** (it depends only on the calendar date). The AI assistant
  is a rule-based analysis engine computed from that data, not an LLM; swap `answer()` in `lib/ai.ts`
  for a model call to go further.
- Checkout is a demo: no payment is processed and only card brand + last four digits are stored.
  Wire up Stripe before charging real customers.
- Local demo accounts hash passwords with PBKDF2 in the browser. This is for demonstration only.
- Customer names, testimonials and statistics on the landing page are placeholder copy.
- The footer "powered by DevTop" bar: **Go to our page** opens the DevTop site; the small **—** reveals
  **Post**, which asks for an admin code checked server-side by `app/api/devtop/post/route.ts`
  (`DEVTOP_POST_CODE`, optional `DEVTOP_PUBLISH_URL`). A site can only be posted once per browser.
- Chart colours for multi-series charts come from a palette validated for colour-blind separation on
  dark surfaces; every multi-series chart also has a legend and tooltips.
