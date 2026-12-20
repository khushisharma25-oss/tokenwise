import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createSlidingWindowRateLimiter,
  type SlidingWindowRateLimiter,
} from '../lib/rateLimit';
import { createSupabaseAdminClient } from '../lib/supabaseAdmin';
import {
  buildSecurityHeaders,
  type NormalizedServerRequest,
  type NormalizedServerResponse,
} from './types';

export interface PublicWorkloadLine {
  id?: string;
  label: string;
  modelName: string;
  provider?: string;
  requestsPerDay: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  monthlyCostUsd: number;
}

export interface PublicRecommendation {
  modelName: string;
  provider?: string;
  reason?: string;
  estimatedMonthlyCostUsd?: number;
}

export interface PublicReportData {
  title: string;
  summary?: string;
  totalMonthlyCostUsd: number;
  optimizedMonthlyCostUsd: number;
  estimatedMonthlySavingsUsd: number;
  savingsPercent: number;
  workloadLines: PublicWorkloadLine[];
  recommendations: PublicRecommendation[];
  generatedAt: string;
}

export interface ReportsHandlerDeps {
  supabase?: SupabaseClient | null;
  rateLimiter?: SlidingWindowRateLimiter;
  allowedOrigins?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PRIVATE_KEYS = new Set([
  'email',
  'company',
  'companyname',
  'lead',
  'user',
  'phone',
  'ip',
  'useragent',
  'apikey',
  'secret',
]);

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Recursively strips any private/PII keys from an object before storing or returning.
 */
export function stripPrivateFields<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripPrivateFields(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (PRIVATE_KEYS.has(key.toLowerCase())) {
        continue;
      }
      out[key] = stripPrivateFields(val);
    }
    return out as T;
  }
  return input;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function toNonEmptyString(value: unknown, fallback: string, maxLen = 200): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export function validateAndSanitizeReportPayload(
  raw: unknown
): { valid: true; data: PublicReportData } | { valid: false; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, message: 'Request body must be a JSON object.' };
  }

  const sanitized = stripPrivateFields(raw as Record<string, unknown>);

  const rawLines = Array.isArray(sanitized.workloadLines) ? sanitized.workloadLines : [];
  if (rawLines.length === 0) {
    return {
      valid: false,
      message: 'At least one workload line is required to create a report.',
    };
  }
  if (rawLines.length > 50) {
    return {
      valid: false,
      message: 'A report may contain at most 50 workload lines.',
    };
  }

  const workloadLines: PublicWorkloadLine[] = rawLines.map((line, idx) => {
    const item =
      line && typeof line === 'object' ? (line as Record<string, unknown>) : {};
    return {
      id: typeof item.id === 'string' ? item.id.slice(0, 64) : `line-${idx + 1}`,
      label: toNonEmptyString(item.label, `Workload ${idx + 1}`, 120),
      modelName: toNonEmptyString(item.modelName, 'Unknown Model', 120),
      provider:
        typeof item.provider === 'string' ? item.provider.slice(0, 80) : undefined,
      requestsPerDay: toFiniteNumber(item.requestsPerDay, 0),
      avgInputTokens: toFiniteNumber(item.avgInputTokens, 0),
      avgOutputTokens: toFiniteNumber(item.avgOutputTokens, 0),
      monthlyCostUsd: toFiniteNumber(item.monthlyCostUsd, 0),
    };
  });

  const rawRecs = Array.isArray(sanitized.recommendations)
    ? sanitized.recommendations.slice(0, 20)
    : [];
  const recommendations: PublicRecommendation[] = rawRecs.map((rec) => {
    const item = rec && typeof rec === 'object' ? (rec as Record<string, unknown>) : {};
    return {
      modelName: toNonEmptyString(item.modelName, 'Recommended Model', 120),
      provider:
        typeof item.provider === 'string' ? item.provider.slice(0, 80) : undefined,
      reason: typeof item.reason === 'string' ? item.reason.slice(0, 300) : undefined,
      estimatedMonthlyCostUsd:
        typeof item.estimatedMonthlyCostUsd === 'number'
          ? toFiniteNumber(item.estimatedMonthlyCostUsd, 0)
          : undefined,
    };
  });

  const totalMonthlyCostUsd = toFiniteNumber(sanitized.totalMonthlyCostUsd, 0);
  const optimizedMonthlyCostUsd = toFiniteNumber(
    sanitized.optimizedMonthlyCostUsd,
    totalMonthlyCostUsd
  );
  const estimatedMonthlySavingsUsd = toFiniteNumber(
    sanitized.estimatedMonthlySavingsUsd,
    Math.max(0, totalMonthlyCostUsd - optimizedMonthlyCostUsd)
  );
  const savingsPercent = toFiniteNumber(
    sanitized.savingsPercent,
    totalMonthlyCostUsd > 0
      ? Math.round((estimatedMonthlySavingsUsd / totalMonthlyCostUsd) * 100)
      : 0
  );

  return {
    valid: true,
    data: {
      title: toNonEmptyString(
        sanitized.title,
        'TokenWise LLM Cost Optimization Report',
        160
      ),
      summary:
        typeof sanitized.summary === 'string'
          ? sanitized.summary.trim().slice(0, 500)
          : undefined,
      totalMonthlyCostUsd,
      optimizedMonthlyCostUsd,
      estimatedMonthlySavingsUsd,
      savingsPercent: Math.min(100, savingsPercent),
      workloadLines,
      recommendations,
      generatedAt:
        typeof sanitized.generatedAt === 'string'
          ? sanitized.generatedAt
          : new Date().toISOString(),
    },
  };
}

export function createReportsHandler(deps: ReportsHandlerDeps = {}) {
  const rateLimiter =
    deps.rateLimiter ??
    createSlidingWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 });

  return async function handleReportsRequest(
    req: NormalizedServerRequest,
    queryId?: string
  ): Promise<NormalizedServerResponse> {
    const headers = buildSecurityHeaders(req.headers, deps.allowedOrigins);
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';

    if (req.method === 'OPTIONS') {
      return { status: 204, headers, body: {} };
    }

    const supabase =
      deps.supabase === undefined
        ? (() => {
            const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            return url && serviceRoleKey
              ? createSupabaseAdminClient({ supabaseUrl: url, serviceRoleKey })
              : null;
          })()
        : deps.supabase;
    if (!supabase) {
      return {
        status: 500,
        headers,
        body: {
          success: false,
          code: 'SERVER_MISCONFIGURED',
          message: 'Report storage is not configured on the server.',
        },
      };
    }

    if (req.method === 'GET') {
      if (!isValidUuid(queryId)) {
        return {
          status: 400,
          headers,
          body: {
            success: false,
            code: 'INVALID_REPORT_ID',
            message: 'Invalid report ID format. Expected a valid UUID.',
          },
        };
      }

      const { data, error } = await supabase
        .from('shared_reports')
        .select('id, report_data, created_at')
        .eq('id', queryId.trim())
        .maybeSingle();

      if (error) {
        return {
          status: 500,
          headers,
          body: {
            success: false,
            code: 'DATABASE_ERROR',
            message: 'Failed to retrieve report.',
          },
        };
      }

      if (!data) {
        return {
          status: 404,
          headers,
          body: {
            success: false,
            code: 'REPORT_NOT_FOUND',
            message: 'Report not found or no longer available.',
          },
        };
      }

      return {
        status: 200,
        headers,
        body: {
          success: true,
          id: data.id,
          createdAt: data.created_at,
          report: stripPrivateFields(data.report_data),
        },
      };
    }

    if (req.method === 'POST') {
      if (req.rawBodyError === 'PAYLOAD_TOO_LARGE') {
        return {
          status: 413,
          headers,
          body: {
            success: false,
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Report payload exceeds maximum allowed size.',
          },
        };
      }
      if (req.rawBodyError === 'INVALID_JSON') {
        return {
          status: 400,
          headers,
          body: {
            success: false,
            code: 'INVALID_JSON',
            message: 'Request body must be valid JSON.',
          },
        };
      }

      const rate = rateLimiter.check(req.clientIp || 'unknown');
      if (!rate.allowed) {
        return {
          status: 429,
          headers: {
            ...headers,
            'Retry-After': String(rate.retryAfterSeconds ?? 60),
          },
          body: {
            success: false,
            code: 'RATE_LIMITED',
            message: 'Too many report requests. Please try again shortly.',
          },
        };
      }

      const validation = validateAndSanitizeReportPayload(req.body);
      if (!validation.valid) {
        return {
          status: 400,
          headers,
          body: {
            success: false,
            code: 'VALIDATION_ERROR',
            message: validation.message,
          },
        };
      }

      const id = randomUUID();
      const { error } = await supabase.from('shared_reports').insert({
        id,
        report_data: validation.data,
      });

      if (error) {
        return {
          status: 500,
          headers,
          body: {
            success: false,
            code: 'DATABASE_ERROR',
            message: 'Failed to save report snapshot.',
          },
        };
      }

      return {
        status: 201,
        headers,
        body: {
          success: true,
          id,
          sharePath: `/report/${id}`,
          report: validation.data,
        },
      };
    }

    return {
      status: 405,
      headers,
      body: {
        success: false,
        code: 'METHOD_NOT_ALLOWED',
        message: 'Method not allowed. Use GET or POST.',
      },
    };
  };
}

export function createReportsHandlerFromEnv(env: Record<string, string | undefined>) {
  return createReportsHandler({
    allowedOrigins: env.ALLOWED_ORIGINS,
  });
}
