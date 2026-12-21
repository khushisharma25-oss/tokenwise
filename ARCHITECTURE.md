# TokenWise Architecture

## Overview

TokenWise is a client-rendered React + TypeScript SPA (`src/`) paired with stateless Vercel Serverless Functions (`api/`) that delegate to shared, testable Node handlers (`server/`).

## Directory Structure

- `src/pages/` — Route views: `LandingPage.tsx` (`/`), `AnalyzerPage.tsx` (`/analyze`), `ReportPage.tsx` (`/report/:id`).
- `src/components/` — UI modules (`ModelComparator`, `MonthlyCostCalculator`, `AIIntakeSection`, `LeadCaptureSection`, `DashboardPreview`).
- `src/utils/` — Pure deterministic logic (`costCalculator.ts`, `routingEngine.ts`, `workloadHelpers.ts`, `leadValidation.ts`).
- `src/services/` — Frontend API clients (`leadService.ts`, `aiIntakeService.ts`, `reportService.ts`).
- `api/` — Vercel Serverless entrypoints (`leads.ts`, `ai-intake.ts`, `reports.ts`, `og.ts`, `report-meta.ts`).
- `server/handlers/` — Request handlers (`leadsHandler.ts`, `aiIntakeHandler.ts`, `reportsHandler.ts`).
- `server/lib/` — Shared server utilities (`supabaseAdmin.ts`, `resendEmail.ts`, `llmBudget.ts`, `rateLimit.ts`, `validation.ts`, `httpAdapter.ts`).
- `server/viteApiPlugin.ts` — Local Vite dev middleware mounting `/api/leads`, `/api/ai-intake`, and `/api/reports`.
- `supabase/migrations/` — PostgreSQL schema & RLS migrations.

## Data Flow & Security

1. **Client-Side Calculations**: Pricing comparisons and monthly cost breakdowns run deterministically in the browser using `src/data/llmPricing.ts`.
2. **Server-Side Secrets**: `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and `OPENAI_API_KEY` are only read in `api/` and `server/`. They are never bundled into `src/`.
3. **Database & RLS**: `leads`, `llm_daily_usage`, and `shared_reports` all have Row Level Security enabled. Public reports strip PII (`email`, `company`, `companyName`, etc.) on both write and read.
