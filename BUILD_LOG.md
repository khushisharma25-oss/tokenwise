# TokenWise Build Log

## Project Objective

Build **TokenWise**, an LLM Cost Optimizer web application for the Credex Web Development Internship assignment that helps teams compare model unit economics, estimate monthly API spend, receive routing recommendations, capture leads, and share privacy-safe cost optimization reports.

## Problem Being Solved

AI teams frequently overpay for LLM APIs by routing simple workloads to flagship models without modeling token volumes, input/output ratios, or alternative providers. TokenWise provides deterministic cost modeling and actionable routing guidance.

## Technology Stack

- **Frontend**: React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, React Router v7, Lucide React
- **Backend**: Vercel Serverless Functions (`api/*.ts`), Node HTTP adapter (`server/lib/httpAdapter.ts`), Vite dev middleware (`server/viteApiPlugin.ts`)
- **Database**: Supabase PostgreSQL with Row Level Security (`supabase/migrations/`)
- **Email**: Resend (`resend` v6.50.0)
- **Testing & Tooling**: Vitest 5, ESLint 9, Prettier 3

## Development Stages

1. **Landing & Design System**: Built dark-mode UI (`LandingPage.tsx`, `Navbar.tsx`, `Footer.tsx`, `DashboardPreview.tsx`).
2. **Model Comparison**: Implemented `ModelComparator.tsx` and `src/data/llmPricing.ts` with verified per-1M token pricing.
3. **Monthly Cost Calculator**: Built `MonthlyCostCalculator.tsx` and `src/utils/costCalculator.ts` for multi-workload modeling.
4. **AI Intake & Routing**: Implemented `AIIntakeSection.tsx`, `src/utils/routingEngine.ts`, and `/api/ai-intake`.
5. **Backend, Supabase, Lead Capture & Resend**: Added `leads` and `llm_daily_usage` migrations, `leadsHandler.ts`, `resendEmail.ts`, and `LeadCaptureSection.tsx`.
6. **Shareable Public Reports**: Added `shared_reports` migration, `reportsHandler.ts`, `ReportPage.tsx` (`/report/:id`), `/api/og`, and `/api/report-meta`.

## Architecture & Implementation Decisions

- **Shared Handler Pattern**: Business logic lives in `server/handlers/` so both Vercel (`api/*.ts`) and local Vite dev (`server/viteApiPlugin.ts`) execute identical validation, rate limiting, and error handling.
- **Deterministic Pricing**: Cost calculations use static verified pricing data rather than live scraping to guarantee reproducible results.

## Daily \$5 LLM Spending Limit

`server/lib/llmBudget.ts` enforces a daily USD cap (`LLM_DAILY_BUDGET_USD`, defaulting to `$5`) tracked in Supabase `llm_daily_usage` before invoking OpenAI in `/api/ai-intake`.

## Security & RLS

- RLS is enabled on `leads`, `llm_daily_usage`, and `shared_reports`.
- Service-role credentials remain strictly server-side.
- `reportsHandler.ts` recursively strips `email`, `company`, `companyName`, `lead`, `user`, `phone`, `ip`, `userAgent`, `apiKey`, and `secret` from public reports.

## Testing Results

- **Automated Tests**: 10 test files passed, **61/61 tests passed** (`npm test`).
- **ESLint**: Passed with 0 errors (`npm run lint`).
- **Production Build**: `tsc -b && vite build` succeeded (`1,670 modules transformed`).

## Known Limitations & Unresolved Issues

- **Vercel ESM Module Resolution**: Because `package.json` uses `"type": "module"`, extensionless relative imports in `api/*.ts` and `server/**/*.ts` can cause `ERR_MODULE_NOT_FOUND` (`A server error has occurred`, HTTP 500) in Vercel's Node ESM runtime until `.js` extensions are added to relative imports.
- **Resend Email Delivery**: Live Resend delivery has **not** been verified end-to-end in production; requires a verified sender/domain in Resend.
- **Shareable Public Report Storage**: Live Supabase `shared_reports` persistence and `/report/:id` retrieval have **not** been verified in a live deployed environment.

## Deployment Details & Future Improvements

- Deployed/configured for Vercel via `vercel.json` with `/report/:id` → `/api/report-meta?id=:id` rewrite.
- Future improvements: Add `.js` extensions to all `api/` and `server/` relative imports for Vercel ESM compatibility, verify Resend domain, and run live E2E smoke tests.
