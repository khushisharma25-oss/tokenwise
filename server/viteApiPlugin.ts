import type { Plugin } from 'vite';
import { loadEnv } from 'vite';
import { createAIIntakeHandlerFromEnv } from './handlers/aiIntakeHandler';
import { createLeadsHandlerFromEnv } from './handlers/leadsHandler';
import { createReportsHandlerFromEnv } from './handlers/reportsHandler';
import { dispatchNodeRequest } from './lib/httpAdapter';

const MAX_LEAD_BODY_BYTES = 16 * 1024;
const MAX_INTAKE_BODY_BYTES = 32 * 1024;
const MAX_REPORT_BODY_BYTES = 64 * 1024;

/**
 * Vite dev-server middleware that mounts /api/leads and /api/ai-intake locally.
 * Uses loadEnv(mode, cwd, '') strictly inside Node — server secrets are NEVER
 * injected into Vite's browser bundle or import.meta.env.
 */
export function tokenwiseApiDevPlugin(): Plugin {
  return {
    name: 'tokenwise-api-dev-middleware',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');

      const getVar = (key: string): string | undefined => process.env[key] ?? env[key];

      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];

        if (pathname === '/api/leads') {
          const handler = createLeadsHandlerFromEnv({
            SUPABASE_URL: getVar('SUPABASE_URL'),
            VITE_SUPABASE_URL: getVar('VITE_SUPABASE_URL'),
            SUPABASE_SERVICE_ROLE_KEY: getVar('SUPABASE_SERVICE_ROLE_KEY'),
            RESEND_API_KEY: getVar('RESEND_API_KEY'),
            RESEND_FROM_EMAIL: getVar('RESEND_FROM_EMAIL'),
            LEAD_RATE_LIMIT_MAX: getVar('LEAD_RATE_LIMIT_MAX'),
            LEAD_RATE_LIMIT_WINDOW_MS: getVar('LEAD_RATE_LIMIT_WINDOW_MS'),
            ALLOWED_ORIGINS: getVar('ALLOWED_ORIGINS'),
          });

          void dispatchNodeRequest(req, res, handler, MAX_LEAD_BODY_BYTES).catch(() => {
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
          });
          return;
        }

        if (pathname === '/api/ai-intake') {
          const handler = createAIIntakeHandlerFromEnv({
            SUPABASE_URL: getVar('SUPABASE_URL'),
            VITE_SUPABASE_URL: getVar('VITE_SUPABASE_URL'),
            SUPABASE_SERVICE_ROLE_KEY: getVar('SUPABASE_SERVICE_ROLE_KEY'),
            OPENAI_API_KEY: getVar('OPENAI_API_KEY'),
            OPENAI_MODEL: getVar('OPENAI_MODEL'),
            LLM_DAILY_BUDGET_USD: getVar('LLM_DAILY_BUDGET_USD'),
            AI_INTAKE_RATE_LIMIT_MAX: getVar('AI_INTAKE_RATE_LIMIT_MAX'),
            AI_INTAKE_RATE_LIMIT_WINDOW_MS: getVar('AI_INTAKE_RATE_LIMIT_WINDOW_MS'),
            ALLOWED_ORIGINS: getVar('ALLOWED_ORIGINS'),
          });

          void dispatchNodeRequest(req, res, handler, MAX_INTAKE_BODY_BYTES).catch(() => {
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(
                JSON.stringify({
                  error: 'LLM_REQUEST_FAILED',
                  message: 'Internal server error handling AI intake request.',
                })
              );
            }
          });
          return;
        }

        if (pathname === '/api/reports') {
          const url = new URL(req.url ?? '/', 'http://localhost');
          const queryId = url.searchParams.get('id') ?? undefined;
          const handler = createReportsHandlerFromEnv({
            ALLOWED_ORIGINS: getVar('ALLOWED_ORIGINS'),
          });

          void dispatchNodeRequest(
            req,
            res,
            (normalizedReq) => handler(normalizedReq, queryId),
            MAX_REPORT_BODY_BYTES
          ).catch(() => {
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(
                JSON.stringify({
                  success: false,
                  code: 'DATABASE_ERROR',
                  message: 'Internal server error handling report request.',
                })
              );
            }
          });
          return;
        }

        next();
      });
    },
  };
}
