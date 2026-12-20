# TokenWise — Stage 5: Backend, Lead Capture & Security Guide

This document covers the Supabase database setup, SQL migrations, Row Level Security (RLS), environment variables, Resend transactional email integration, server-side endpoints, and the hard **\$5.00 USD / UTC day** LLM spend limit added in Stage 5.

---

## 1. Architecture Overview

```text
Browser (React + Vite)
  ├── src/lib/supabaseClient.ts     Uses ONLY VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
  ├── src/components/LeadCaptureSection.tsx
  └── src/services/leadService.ts   Calls POST /api/leads (never holds DB/email secrets)
            │
            ▼
Server / Serverless Layer (Node / Vercel Functions / Vite Dev Middleware)
  ├── api/leads.ts                  Serverless entry for POST /api/leads
  ├── api/ai-intake.ts              Serverless entry for POST /api/ai-intake
  ├── server/viteApiPlugin.ts       Mounts the same handlers during `npm run dev`
  ├── server/handlers/leadsHandler.ts
  ├── server/handlers/aiIntakeHandler.ts
  └── server/lib/
        ├── validation.ts           Server-side validation, sanitization & max lengths
        ├── rateLimit.ts            Per-IP sliding-window rate limiter
        ├── supabaseAdmin.ts        Server-only service_role client
        ├── resendEmail.ts          Server-only Resend email dispatcher
        └── llmBudget.ts            Hard $5.00/day UTC LLM spend cap guard
            │
            ├──► Supabase Postgres (public.leads, public.llm_daily_usage + RLS + RPCs)
            ├──► Resend API (transactional confirmation email)
            └──► LLM Provider API (only when OPENAI_API_KEY is set & under $5/day cap)
```

---

## 2. Supabase Setup Instructions

1. Open your project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Confirm your frontend environment variables exist in `tokenwise/.env.local`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Copy your **service role key** (server-side only):
   - Go to **Project Settings → API → `service_role` (secret)**.
   - Add it to `tokenwise/.env.local` as `SUPABASE_SERVICE_ROLE_KEY=...` (do **NOT** prefix with `VITE_`).
   - Also add it to your hosting platform's server environment variables (e.g. Vercel → Settings → Environment Variables).
4. Apply the SQL migration (Section 3 below).

> **Important:** Never commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code, Git history, or client-side logs.

---

## 3. Database Migration & Row Level Security (RLS)

Migration file: [`supabase/migrations/20261220000000_create_leads_and_llm_usage.sql`](supabase/migrations/20261220000000_create_leads_and_llm_usage.sql)

### How to run it

- **Option A (Supabase SQL Editor — easiest):**
  1. Open **SQL Editor → New Query** in the Supabase Dashboard.
  2. Paste the full contents of `supabase/migrations/20261220000000_create_leads_and_llm_usage.sql`.
  3. Click **Run**.
- **Option B (Supabase CLI):**
  ```bash
  supabase link --project-ref <your-project-ref>
  supabase db push
  ```

### Tables created

#### `public.leads`
| Column | Type | Nullable | Constraints |
| --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key, default `gen_random_uuid()` |
| `email` | `TEXT` | No | Normalized lowercase, unique index, format regex, max 254 chars |
| `company_name` | `TEXT` | Yes | Max 120 chars |
| `job_role` | `TEXT` | Yes | Max 120 chars |
| `monthly_llm_spend_band` | `TEXT` | Yes | Allow-list: `under_500`, `500_2500`, `2500_10000`, `10000_50000`, `over_50000`, `not_sure` |
| `report_url` | `TEXT` | Yes | Max 500 chars, must be `http(s)://` or safe relative `/path` |
| `created_at` | `TIMESTAMPTZ` | No | Default `now()` |

#### `public.llm_daily_usage`
Tracks atomic daily UTC spend (`reserved_usd`, `spent_usd`, `request_count`) and exposes two `SECURITY DEFINER` RPC functions restricted exclusively to `service_role`:
- `public.reserve_llm_budget(p_usage_date, p_estimated_cost_usd, p_daily_limit_usd)`
- `public.settle_llm_budget(p_usage_date, p_reserved_cost_usd, p_actual_cost_usd)`

### Row Level Security (RLS) Posture

- `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` are enabled on both tables.
- All privileges are explicitly revoked from `PUBLIC`, `anon`, and `authenticated`.
- Restrictive deny-all policies (`USING (false)` / `WITH CHECK (false)`) prevent `anon` and `authenticated` visitors from selecting, inserting, updating, or deleting any row—even if a permissive policy were accidentally added later.
- Only the server-side `service_role` client (used exclusively inside `api/` and `server/`) can insert leads or call the budget RPCs.

---

## 4. Environment Variables

A safe template is provided in [`.env.example`](.env.example).

### Frontend variables (bundled into browser — safe to expose)

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase publishable anon key (zero access to `leads` due to RLS) |
| `VITE_LEAD_SUBMIT_ENDPOINT` | No | Defaults to same-origin `/api/leads` |
| `VITE_AI_INTAKE_ENDPOINT` | No | Optional endpoint URL for live AI intake (e.g. `/api/ai-intake`) |

### Server-only variables (NEVER prefix with `VITE_`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (for lead saves & durable \$5 cap) | Server-side Supabase admin key |
| `SUPABASE_URL` | No | Optional server override (falls back to `VITE_SUPABASE_URL`) |
| `RESEND_API_KEY` | Yes (for emails) | Resend API key for confirmation emails |
| `RESEND_FROM_EMAIL` | Yes (for emails) | Verified Resend sender (e.g. `TokenWise <reports@yourdomain.com>`) |
| `OPENAI_API_KEY` | No | Enables live `/api/ai-intake` extraction (protected by \$5/day cap) |
| `OPENAI_MODEL` | No | Defaults to `gpt-4o-mini` |
| `LLM_DAILY_BUDGET_USD` | No | Optional **lower** cap; clamped strictly to `<= 5.00` |
| `LEAD_RATE_LIMIT_MAX` | No | Requests per window per IP for `/api/leads` (default `5`) |
| `LEAD_RATE_LIMIT_WINDOW_MS` | No | Window duration in ms (default `60000`) |
| `AI_INTAKE_RATE_LIMIT_MAX` | No | Requests per window per IP for `/api/ai-intake` (default `10`) |
| `AI_INTAKE_RATE_LIMIT_WINDOW_MS` | No | Window duration in ms (default `60000`) |
| `ALLOWED_ORIGINS` | No | Comma-separated CORS allow-list for cross-origin deployments |

---

## 5. Resend Transactional Email Setup

1. Create an account at [resend.com](https://resend.com).
2. Generate an API key and set `RESEND_API_KEY=re_...` in `.env.local` / hosting env.
3. Verify a sender domain in Resend and set `RESEND_FROM_EMAIL="TokenWise <reports@yourdomain.com>"`.
   - For quick testing without a custom domain, Resend supports `onboarding@resend.dev`, which only delivers to the email address tied to your Resend account.
4. **Honest unconfigured behavior:** If `RESEND_API_KEY` or `RESEND_FROM_EMAIL` is missing, `/api/leads` still saves the lead to Supabase, returns `emailStatus: "not_configured"`, and the UI explicitly displays **"Email not sent"**. If Resend returns an error, the API returns `emailStatus: "failed"` and the UI informs the user honestly.
5. **Security:** All user-supplied values interpolated into the HTML email body are escaped via `escapeHtml()`, and `reportUrl` is validated to allow only `http://`, `https://`, or safe relative `/...` paths (blocking `javascript:` and protocol-relative `//` links).

---

## 6. Hard \$5.00 / Day LLM Spend Protection

Implemented in [`server/lib/llmBudget.ts`](server/lib/llmBudget.ts) and enforced in [`server/handlers/aiIntakeHandler.ts`](server/handlers/aiIntakeHandler.ts).

- **Hard ceiling:** `HARD_DAILY_LLM_SPEND_LIMIT_USD = 5.0` is enforced both in TypeScript (`Math.min(configured, 5.0)`) and inside Postgres (`LEAST(COALESCE(p_daily_limit_usd, 5.0), 5.0)`). Environment variables cannot raise it above \$5.00.
- **Pre-call atomic reservation:** Before invoking the LLM provider API, the backend reserves a conservative worst-case cost (`$0.025` default per request) for the current UTC date (`YYYY-MM-DD`).
- **Post-call settlement:** Once the provider responds with token counts (`usage.prompt_tokens`, `usage.completion_tokens`), the reservation is settled to the actual calculated cost. If the call fails before producing a completion, the reservation is released to `0`.
- **Fail-closed guarantee:** When Supabase service-role credentials are configured, if the `reserve_llm_budget` RPC errors or cannot be reached, the backend returns HTTP `503` (`BUDGET_CHECK_FAILED`) and **refuses** to call the LLM provider.
- **What happens when the \$5.00 daily limit is reached:**
  - `POST /api/ai-intake` returns HTTP **`429 Too Many Requests`** with `error: "DAILY_BUDGET_EXCEEDED"`, `dailyLimitUsd`, `committedUsd`, `remainingUsd: 0`, and `resetsAtUtc` (next `00:00:00.000Z`).
  - No further upstream LLM API calls are made until the next UTC day begins.
  - TokenWise's deterministic Model Comparator, Monthly Cost Calculator, and Rule-Based AI Intake remain 100% functional at \$0 cost.
- **Fallback caveat:** If `SUPABASE_SERVICE_ROLE_KEY` is not configured locally, the guard falls back to an in-memory per-process counter for development convenience. For production across multiple serverless instances, `SUPABASE_SERVICE_ROLE_KEY` and the `llm_daily_usage` migration are required for a globally atomic cap.

---

## 7. Backend Security Controls

| Control | Implementation |
| --- | --- |
| Secret isolation | Non-`VITE_` env vars are read exclusively in `server/` and `api/`; never bundled by Vite |
| Database access control | RLS enabled & forced; `anon`/`authenticated` privileges revoked; restrictive deny-all policies |
| Input validation & sanitization | Control characters stripped, whitespace collapsed, emails lowercased, strict max lengths (`email`: 254, `companyName`: 120, `jobRole`: 120, `reportUrl`: 500, `description`: 4000), spend band allow-list |
| Duplicate prevention | Client-side submission lock + `localStorage` tracking + server/DB unique index on `lower(email)` (`409 DUPLICATE_LEAD`) |
| Rate limiting | Sliding-window per-IP limiter (`5 req/min` on `/api/leads`, `10 req/min` on `/api/ai-intake`), returns `429` with `Retry-After` and `X-RateLimit-*` headers |
| Payload size limit | Raw byte limits enforced before JSON parsing (`16 KB` for `/api/leads`, `32 KB` for `/api/ai-intake`) |
| Security headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, strict origin allow-list when `ALLOWED_ORIGINS` is set |
| Email XSS protection | All HTML template fields escaped; `reportUrl` restricted to safe schemes |
| Safe error handling | Internal DB/provider errors are never leaked to clients |

> **Production scaling note:** The included sliding-window rate limiter stores hit timestamps in process memory (effective for local dev and warm single-instance containers). For high-traffic, horizontally scaled multi-region deployments, replace it with a distributed store such as Upstash Redis or a Postgres rate-limit table.

---

## 8. Running Locally

```bash
cd tokenwise
npm install
npm run dev
```

During `npm run dev`, `server/viteApiPlugin.ts` mounts `/api/leads` and `/api/ai-intake` on the local Vite dev server using the same handler code as the production Vercel functions in `api/`.

Note: `npm run preview` serves only the static production build (`dist/`) and does not execute serverless functions. To test `/api/*` against a production build, deploy to Vercel or run `vercel dev`.

To run tests, lint, and build checks:
```bash
npm test
npm run lint
npm run build
```
