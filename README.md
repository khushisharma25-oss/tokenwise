# TokenWise — LLM Cost Optimizer

TokenWise is a full-stack web application for comparing Large Language Model (LLM) unit economics, estimating monthly API spend across multiple workloads, generating rule-based and AI-assisted routing recommendations, and sharing cost optimization snapshots.

## Features

- **Model Pricing Comparator**: Side-by-side comparison of verified provider rates (`src/data/llmPricing.ts`) across OpenAI, Anthropic, Google, Mistral, DeepSeek, and Groq.
- **Monthly Cost Calculator**: Deterministic per-workload and portfolio cost modeling (`src/utils/costCalculator.ts`) with local storage persistence.
- **AI Intake & Routing**: Workload intake (`src/components/AIIntakeSection.tsx` + `/api/ai-intake`) with rule-based routing (`src/utils/routingEngine.ts`) and optional LLM-backed recommendations.
- **Daily \$5 LLM Spending Limit**: Server-side daily budget enforcement (`server/lib/llmBudget.ts`) backed by Supabase `llm_daily_usage`.
- **Lead Capture & Email Confirmation**: Validated lead submission (`src/components/LeadCaptureSection.tsx` + `/api/leads`) stored in Supabase `leads` with optional Resend confirmation email.
- **Shareable Public Reports**: Privacy-safe report snapshots (`/report/:id` + `/api/reports`) with dynamic Open Graph/Twitter metadata (`/api/report-meta`, `/api/og`).

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, Lucide React
- **Backend**: Vercel Serverless Functions (`api/*.ts`) + Node/Vite dev middleware (`server/`)
- **Database**: Supabase (PostgreSQL + Row Level Security)
- **Email**: Resend (`resend` SDK)
- **Testing & Quality**: Vitest 5, ESLint 9, Prettier 3

## Installation

```bash
cd tokenwise
npm install
```

## Environment Configuration

Copy `.env.example` to `.env.local` and configure:

- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anonymous/public key
- `SUPABASE_URL` — Supabase project URL (server-side)
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service-role key (server-side only)
- `RESEND_API_KEY` — Resend API key (server-side only)
- `RESEND_FROM_EMAIL` — Verified Resend sender email
- `OPENAI_API_KEY` — OpenAI API key for AI intake (optional)
- `LLM_DAILY_BUDGET_USD` — Daily LLM spend cap (default `5`)
- `ALLOWED_ORIGINS` — Comma-separated allowed CORS origins

## Local Development

```bash
npm run dev
```

## Testing & Quality Commands

```bash
npm test              # Run Vitest suite
npm run lint          # Run ESLint
npm run format:check  # Check Prettier formatting
npm run build         # TypeScript check + Vite production build
```

## Deployment

Configured for Vercel via `vercel.json` with SPA rewrites and `/report/:id` → `/api/report-meta?id=:id` metadata injection. See `BUILD_LOG.md` for known deployment/runtime limitations.
