# TokenWise Development Log

## Chronological Progress

- **Stage 1 — Foundation**: Set up React 19 + Vite 6 + Tailwind CSS v4 + React Router v7 (`App.tsx`, `MainLayout.tsx`, `LandingPage.tsx`).
- **Stage 2 — Pricing & Comparison**: Added `src/data/llmPricing.ts` and `ModelComparator.tsx` with up to 3-model side-by-side comparison.
- **Stage 3 — Cost Calculator**: Added `MonthlyCostCalculator.tsx` and `costCalculator.ts` with multi-workload aggregation.
- **Stage 4 — AI Intake**: Added `AIIntakeSection.tsx`, `routingEngine.ts`, `/api/ai-intake`, and `$5` daily budget enforcement (`llmBudget.ts`).
- **Stage 5 — Lead Capture & Backend**: Added Supabase `leads` migration, `leadsHandler.ts`, `resendEmail.ts`, and `LeadCaptureSection.tsx`.
- **Stage 6 — Shareable Public Reports**: Added `shared_reports` migration, `reportsHandler.ts`, `ReportPage.tsx` (`/report/:id`), `/api/og`, and `/api/report-meta`.
- **QA & Debugging**: Identified Vercel ESM extensionless-import issue (`ERR_MODULE_NOT_FOUND` -> HTTP 500) and added `try/catch` in `api/leads.ts`.
