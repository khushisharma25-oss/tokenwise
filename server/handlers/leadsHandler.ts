import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createSlidingWindowRateLimiter,
  type SlidingWindowRateLimiter,
} from '../lib/rateLimit';
import {
  sendLeadConfirmationEmail,
  type EmailDispatchResult,
  type LeadConfirmationEmailInput,
  type ResendConfig,
} from '../lib/resendEmail';
import { createSupabaseAdminClient } from '../lib/supabaseAdmin';
import { validateAndSanitizeLead } from '../lib/validation';
import {
  buildSecurityHeaders,
  type NormalizedServerRequest,
  type NormalizedServerResponse,
} from './types';

export interface LeadsHandlerDependencies {
  supabaseAdmin?: SupabaseClient | null;
  resendConfig?: ResendConfig;
  emailSender?: (
    input: LeadConfirmationEmailInput,
    config: ResendConfig
  ) => Promise<EmailDispatchResult>;
  rateLimiter?: SlidingWindowRateLimiter;
  allowedOriginsEnv?: string;
}

export interface LeadsRuntimeEnv {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  LEAD_RATE_LIMIT_MAX?: string;
  LEAD_RATE_LIMIT_WINDOW_MS?: string;
  ALLOWED_ORIGINS?: string;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const defaultRateLimiter = createSlidingWindowRateLimiter({
  maxRequests: 5,
  windowMs: 60_000,
});

export function createLeadsHandler(deps: LeadsHandlerDependencies) {
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;
  const sendEmail = deps.emailSender ?? sendLeadConfirmationEmail;

  return async function handleLeadsRequest(
    req: NormalizedServerRequest
  ): Promise<NormalizedServerResponse> {
    const baseHeaders = buildSecurityHeaders(req.headers, deps.allowedOriginsEnv);

    if (req.method === 'OPTIONS') {
      return { status: 204, headers: baseHeaders, body: {} };
    }

    if (req.method !== 'POST') {
      return {
        status: 405,
        headers: { ...baseHeaders, Allow: 'POST, OPTIONS' },
        body: {
          success: false,
          code: 'METHOD_NOT_ALLOWED',
          message: 'Only POST requests are allowed on this endpoint.',
        },
      };
    }

    // Per-IP rate limiting (before parsing/DB work)
    const rateResult = rateLimiter.check(req.clientIp);
    const rateHeaders: Record<string, string> = {
      ...baseHeaders,
      'X-RateLimit-Limit': String(rateResult.limit),
      'X-RateLimit-Remaining': String(rateResult.remaining),
    };

    if (!rateResult.allowed) {
      return {
        status: 429,
        headers: {
          ...rateHeaders,
          'Retry-After': String(rateResult.retryAfterSeconds),
        },
        body: {
          success: false,
          code: 'RATE_LIMITED',
          message: `Too many requests from your IP. Please wait ${rateResult.retryAfterSeconds} seconds and try again.`,
          retryAfterSeconds: rateResult.retryAfterSeconds,
        },
      };
    }

    if (req.rawBodyError === 'PAYLOAD_TOO_LARGE') {
      return {
        status: 413,
        headers: rateHeaders,
        body: {
          success: false,
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds the maximum allowed size.',
        },
      };
    }

    if (req.rawBodyError === 'INVALID_JSON') {
      return {
        status: 400,
        headers: rateHeaders,
        body: {
          success: false,
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      };
    }

    // Server-side validation & sanitization
    const validation = validateAndSanitizeLead(req.body);
    if (!validation.ok) {
      return {
        status: 400,
        headers: rateHeaders,
        body: {
          success: false,
          code: 'VALIDATION_ERROR',
          message: validation.message,
          fieldErrors: validation.fieldErrors,
        },
      };
    }

    // Verify Supabase server-side client is configured
    const supabase = deps.supabaseAdmin;
    if (!supabase) {
      return {
        status: 503,
        headers: rateHeaders,
        body: {
          success: false,
          code: 'BACKEND_NOT_CONFIGURED',
          message:
            'Lead storage is not configured on the server yet. Add SUPABASE_SERVICE_ROLE_KEY to the server environment.',
        },
      };
    }

    const { email, companyName, jobRole, monthlyLlmSpendBand, reportUrl } =
      validation.data;

    try {
      const { data: inserted, error: dbError } = await supabase
        .from('leads')
        .insert({
          email,
          company_name: companyName,
          job_role: jobRole,
          monthly_llm_spend_band: monthlyLlmSpendBand,
          report_url: reportUrl,
        })
        .select('id, created_at')
        .single();

      if (dbError) {
        if (dbError.code === '23505') {
          return {
            status: 409,
            headers: rateHeaders,
            body: {
              success: false,
              code: 'DUPLICATE_LEAD',
              message:
                'A report request for this email address has already been recorded.',
            },
          };
        }

        if (dbError.code === '23514' || dbError.code === '22P02') {
          return {
            status: 400,
            headers: rateHeaders,
            body: {
              success: false,
              code: 'VALIDATION_ERROR',
              message: 'One or more fields did not satisfy database constraints.',
            },
          };
        }

        return {
          status: 500,
          headers: rateHeaders,
          body: {
            success: false,
            code: 'DATABASE_ERROR',
            message:
              'Unable to save your request right now due to a database error. Please try again later.',
          },
        };
      }

      const emailResult = await sendEmail(
        {
          toEmail: email,
          companyName,
          jobRole,
          monthlyLlmSpendBand,
          reportUrl,
        },
        deps.resendConfig ?? {}
      );

      return {
        status: 201,
        headers: rateHeaders,
        body: {
          success: true,
          leadId: inserted.id,
          createdAt: inserted.created_at,
          emailStatus: emailResult.status,
          emailMessage: emailResult.message,
        },
      };
    } catch {
      return {
        status: 500,
        headers: rateHeaders,
        body: {
          success: false,
          code: 'DATABASE_ERROR',
          message:
            'An unexpected server error occurred while saving your request. Please try again.',
        },
      };
    }
  };
}

let cachedEnvRateLimiter: SlidingWindowRateLimiter | null = null;
let cachedEnvRateKey = '';

export function createLeadsHandlerFromEnv(env: LeadsRuntimeEnv) {
  const maxRequests = parsePositiveInt(env.LEAD_RATE_LIMIT_MAX, 5);
  const windowMs = parsePositiveInt(env.LEAD_RATE_LIMIT_WINDOW_MS, 60_000);
  const key = `${maxRequests}:${windowMs}`;

  if (!cachedEnvRateLimiter || cachedEnvRateKey !== key) {
    cachedEnvRateLimiter = createSlidingWindowRateLimiter({ maxRequests, windowMs });
    cachedEnvRateKey = key;
  }

  const supabaseAdmin = createSupabaseAdminClient({
    supabaseUrl: env.SUPABASE_URL ?? env.VITE_SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  });

  return createLeadsHandler({
    supabaseAdmin,
    resendConfig: {
      apiKey: env.RESEND_API_KEY,
      fromEmail: env.RESEND_FROM_EMAIL,
    },
    rateLimiter: cachedEnvRateLimiter,
    allowedOriginsEnv: env.ALLOWED_ORIGINS,
  });
}
