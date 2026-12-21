import type { IncomingMessage, ServerResponse } from 'node:http';
import { createLeadsHandlerFromEnv } from '../server/handlers/leadsHandler';
import { dispatchNodeRequest } from '../server/lib/httpAdapter';

const MAX_LEAD_BODY_BYTES = 16 * 1024; // 16 KB

/**
 * Serverless endpoint: POST /api/leads
 * Compatible with Vercel Serverless Functions and Node http handlers.
 */
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  try {
    const leadsHandler = createLeadsHandlerFromEnv({
      SUPABASE_URL: process.env.SUPABASE_URL,
      VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
      LEAD_RATE_LIMIT_MAX: process.env.LEAD_RATE_LIMIT_MAX,
      LEAD_RATE_LIMIT_WINDOW_MS: process.env.LEAD_RATE_LIMIT_WINDOW_MS,
      ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
    });

    await dispatchNodeRequest(req, res, leadsHandler, MAX_LEAD_BODY_BYTES);
  } catch {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          success: false,
          code: 'DATABASE_ERROR',
          message: 'Internal server error handling lead submission.',
        })
      );
    }
  }
}
