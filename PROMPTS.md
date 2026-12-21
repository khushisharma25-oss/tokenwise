# TokenWise AI Prompts

## AI Intake Endpoint (`/api/ai-intake`)

In `server/handlers/aiIntakeHandler.ts`, when `OPENAI_API_KEY` is configured and within the daily `$5` budget (`server/lib/llmBudget.ts`), TokenWise sends a structured prompt to OpenAI asking for workload classification and model routing recommendations based on:

- Task description / use case
- Monthly request volume
- Average input and output token counts
- Latency and quality sensitivity

When `OPENAI_API_KEY` is not configured or the daily budget is reached, TokenWise falls back to its deterministic rule-based routing engine (`src/utils/routingEngine.ts`).

## Lead Confirmation Email (`server/lib/resendEmail.ts`)

Transactional confirmation emails use a structured HTML + plain-text template (`buildEmailContent`) summarizing submitted company/role/spend-band details and linking to the TokenWise analyzer or report URL when available.
