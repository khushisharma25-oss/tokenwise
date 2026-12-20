import type { IncomingMessage, ServerResponse } from 'node:http';
import { createAIIntakeHandlerFromEnv } from '../server/handlers/aiIntakeHandler';
import { dispatchNodeRequest } from '../server/lib/httpAdapter';

const MAX_INTAKE_BODY_BYTES = 32 * 1024; // 32 KB

/**
 * Serverless endpoint: POST /api/ai-intake
 * Enforces hard $5.00 USD / UTC day LLM API spend limit server-side.
 */
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  const intakeHandler = createAIIntakeHandlerFromEnv({
    SUPABASE_URL: process.env.SUPABASE_URL,
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    OPENAI_MODEL: process.env.OPENAI_MODEL,
    LLM_DAILY_BUDGET_USD: process.env.LLM_DAILY_BUDGET_USD,
    AI_INTAKE_RATE_LIMIT_MAX: process.env.AI_INTAKE_RATE_LIMIT_MAX,
    AI_INTAKE_RATE_LIMIT_WINDOW_MS: process.env.AI_INTAKE_RATE_LIMIT_WINDOW_MS,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
  });

  await dispatchNodeRequest(req, res, intakeHandler, MAX_INTAKE_BODY_BYTES);
}
