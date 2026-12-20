import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createLLMBudgetGuard,
  DEFAULT_RESERVATION_COST_USD,
  estimateRequestCostUsd,
  HARD_DAILY_LLM_SPEND_LIMIT_USD,
  type LLMBudgetGuard,
} from '../lib/llmBudget';
import {
  createSlidingWindowRateLimiter,
  type SlidingWindowRateLimiter,
} from '../lib/rateLimit';
import { createSupabaseAdminClient } from '../lib/supabaseAdmin';
import { validateAndSanitizeIntakeDescription } from '../lib/validation';
import {
  buildSecurityHeaders,
  type NormalizedServerRequest,
  type NormalizedServerResponse,
} from './types';

export interface AIIntakeRuntimeEnv {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  LLM_DAILY_BUDGET_USD?: string;
  AI_INTAKE_RATE_LIMIT_MAX?: string;
  AI_INTAKE_RATE_LIMIT_WINDOW_MS?: string;
  ALLOWED_ORIGINS?: string;
}

export interface AIIntakeLLMResponse {
  extracted: Record<string, unknown>;
  actualCostUsd: number;
}

export interface AIIntakeHandlerDependencies {
  budgetGuard: LLMBudgetGuard;
  rateLimiter?: SlidingWindowRateLimiter;
  openAiApiKey?: string;
  openAiModel?: string;
  allowedOriginsEnv?: string;
  reservationCostUsd?: number;
  callLLM?: (description: string) => Promise<AIIntakeLLMResponse>;
}

const VALID_TIERS = new Set(['flagship', 'mid-tier', 'smallest']);
const VALID_BUDGETS = new Set(['cost-effective', 'balanced', 'performance-first']);

// Conservative ceiling prices for gpt-4o-mini-class intake extraction (USD / 1M tokens)
const DEFAULT_RESERVATION_INPUT_TOKENS = 1600;
const DEFAULT_RESERVATION_OUTPUT_TOKENS = 600;
const DEFAULT_INPUT_PRICE_PER_1M_USD = 0.6;
const DEFAULT_OUTPUT_PRICE_PER_1M_USD = 2.4;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function isValidExtractedPayload(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const r = value as Record<string, unknown>;
  return (
    typeof r.workloadName === 'string' &&
    r.workloadName.trim().length > 0 &&
    typeof r.monthlyRequests === 'number' &&
    Number.isInteger(r.monthlyRequests) &&
    r.monthlyRequests >= 0 &&
    typeof r.inputTokensPerRequest === 'number' &&
    Number.isInteger(r.inputTokensPerRequest) &&
    r.inputTokensPerRequest >= 0 &&
    typeof r.outputTokensPerRequest === 'number' &&
    Number.isInteger(r.outputTokensPerRequest) &&
    r.outputTokensPerRequest >= 0 &&
    typeof r.preferredQualityTier === 'string' &&
    VALID_TIERS.has(r.preferredQualityTier) &&
    typeof r.budgetPreference === 'string' &&
    VALID_BUDGETS.has(r.budgetPreference)
  );
}

async function callOpenAIIntake(
  description: string,
  apiKey: string,
  model: string
): Promise<AIIntakeLLMResponse> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: DEFAULT_RESERVATION_OUTPUT_TOKENS,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'Extract structured LLM workload parameters as strict JSON with keys: ' +
            'workloadName (string), monthlyRequests (non-negative integer), ' +
            'inputTokensPerRequest (non-negative integer), outputTokensPerRequest (non-negative integer), ' +
            'preferredQualityTier ("flagship"|"mid-tier"|"smallest"), ' +
            'budgetPreference ("cost-effective"|"balanced"|"performance-first").',
        },
        {
          role: 'user',
          content: description,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`UPSTREAM_STATUS_${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('EMPTY_LLM_RESPONSE');
  }

  const extracted = JSON.parse(content) as unknown;
  if (!isValidExtractedPayload(extracted)) {
    throw new Error('INVALID_LLM_SCHEMA');
  }

  const promptTokens = data.usage?.prompt_tokens ?? DEFAULT_RESERVATION_INPUT_TOKENS;
  const completionTokens =
    data.usage?.completion_tokens ?? DEFAULT_RESERVATION_OUTPUT_TOKENS;
  const actualCostUsd = estimateRequestCostUsd(
    promptTokens,
    completionTokens,
    DEFAULT_INPUT_PRICE_PER_1M_USD,
    DEFAULT_OUTPUT_PRICE_PER_1M_USD
  );

  return { extracted, actualCostUsd };
}

const defaultRateLimiter = createSlidingWindowRateLimiter({
  maxRequests: 10,
  windowMs: 60_000,
});

function getNextUtcMidnightIso(usageDateUtc: string): string {
  const date = new Date(`${usageDateUtc}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

export function createAIIntakeHandler(deps: AIIntakeHandlerDependencies) {
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;
  const reservationCostUsd = deps.reservationCostUsd ?? DEFAULT_RESERVATION_COST_USD;

  return async function handleAIIntakeRequest(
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
          error: 'METHOD_NOT_ALLOWED',
          message: 'Only POST requests are allowed on this endpoint.',
        },
      };
    }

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
          error: 'RATE_LIMITED',
          message: `Too many AI intake requests. Please retry in ${rateResult.retryAfterSeconds} seconds.`,
        },
      };
    }

    if (req.rawBodyError === 'PAYLOAD_TOO_LARGE') {
      return {
        status: 413,
        headers: rateHeaders,
        body: {
          error: 'PAYLOAD_TOO_LARGE',
          message: 'Request body exceeds the maximum allowed size.',
        },
      };
    }

    if (req.rawBodyError === 'INVALID_JSON') {
      return {
        status: 400,
        headers: rateHeaders,
        body: {
          error: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      };
    }

    const validation = validateAndSanitizeIntakeDescription(req.body);
    if (!validation.ok) {
      return {
        status: 400,
        headers: rateHeaders,
        body: {
          error: 'INVALID_INPUT',
          message: validation.message,
        },
      };
    }

    const hasCustomRunner = typeof deps.callLLM === 'function';
    const apiKey = deps.openAiApiKey?.trim();
    if (!hasCustomRunner && !apiKey) {
      return {
        status: 503,
        headers: rateHeaders,
        body: {
          error: 'LLM_NOT_CONFIGURED',
          message:
            'Live AI extraction is not configured on the server (missing OPENAI_API_KEY). Use the built-in rule-based workload intake mode instead.',
        },
      };
    }

    // Enforce hard $5.00 USD daily spend limit server-side BEFORE calling any LLM API
    const reservation = await deps.budgetGuard.reserve(reservationCostUsd);
    if (!reservation.allowed) {
      if (reservation.reason === 'DAILY_BUDGET_EXCEEDED') {
        return {
          status: 429,
          headers: rateHeaders,
          body: {
            error: 'DAILY_BUDGET_EXCEEDED',
            message: `Daily AI extraction budget ($${HARD_DAILY_LLM_SPEND_LIMIT_USD.toFixed(2)} USD hard cap) has been reached. Limit resets at 00:00 UTC. Please use the rule-based workload intake mode in the meantime.`,
            dailyLimitUsd: reservation.limitUsd,
            committedUsd: Number(reservation.committedUsd.toFixed(4)),
            remainingUsd: 0,
            resetsAtUtc: getNextUtcMidnightIso(reservation.usageDateUtc),
          },
        };
      }

      // Fail closed if budget check cannot be verified
      return {
        status: 503,
        headers: rateHeaders,
        body: {
          error: 'BUDGET_CHECK_FAILED',
          message:
            'Unable to verify daily LLM spend cap. Request blocked as a cost-safety precaution.',
        },
      };
    }

    try {
      const model = deps.openAiModel?.trim() || 'gpt-4o-mini';
      const result = hasCustomRunner
        ? await deps.callLLM!(validation.description)
        : await callOpenAIIntake(validation.description, apiKey!, model);

      await deps.budgetGuard.settle(
        reservation.usageDateUtc,
        reservation.reservedCostUsd,
        result.actualCostUsd
      );

      return {
        status: 200,
        headers: rateHeaders,
        body: {
          extracted: result.extracted,
          budget: {
            dailyLimitUsd: reservation.limitUsd,
            backend: reservation.backend,
          },
        },
      };
    } catch {
      // Conservative settlement: assume 0 cost only if request errored before valid completion
      await deps.budgetGuard.settle(
        reservation.usageDateUtc,
        reservation.reservedCostUsd,
        0
      );

      return {
        status: 502,
        headers: rateHeaders,
        body: {
          error: 'LLM_REQUEST_FAILED',
          message:
            'The upstream AI extraction request failed. Please retry or use the rule-based intake mode.',
        },
      };
    }
  };
}

let cachedSupabaseAdmin: SupabaseClient | null = null;
let cachedSupabaseKey = '';
let cachedBudgetGuard: LLMBudgetGuard | null = null;
let cachedBudgetKey = '';
let cachedIntakeLimiter: SlidingWindowRateLimiter | null = null;
let cachedIntakeLimiterKey = '';

export function createAIIntakeHandlerFromEnv(env: AIIntakeRuntimeEnv) {
  const supabaseUrl = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL;
  const supabaseServiceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const sbKey = `${supabaseUrl ?? ''}:${supabaseServiceRoleKey ? 'set' : 'unset'}`;
  if (!cachedBudgetGuard || cachedSupabaseKey !== sbKey) {
    cachedSupabaseAdmin = createSupabaseAdminClient({
      supabaseUrl,
      serviceRoleKey: supabaseServiceRoleKey,
    });
    cachedSupabaseKey = sbKey;
    cachedBudgetGuard = null;
  }

  const budgetKey = `${sbKey}:${env.LLM_DAILY_BUDGET_USD ?? ''}`;
  if (!cachedBudgetGuard || cachedBudgetKey !== budgetKey) {
    cachedBudgetGuard = createLLMBudgetGuard({
      supabaseAdmin: cachedSupabaseAdmin,
      configuredLimitEnv: env.LLM_DAILY_BUDGET_USD,
    });
    cachedBudgetKey = budgetKey;
  }

  const maxRequests = parsePositiveInt(env.AI_INTAKE_RATE_LIMIT_MAX, 10);
  const windowMs = parsePositiveInt(env.AI_INTAKE_RATE_LIMIT_WINDOW_MS, 60_000);
  const limKey = `${maxRequests}:${windowMs}`;
  if (!cachedIntakeLimiter || cachedIntakeLimiterKey !== limKey) {
    cachedIntakeLimiter = createSlidingWindowRateLimiter({ maxRequests, windowMs });
    cachedIntakeLimiterKey = limKey;
  }

  return createAIIntakeHandler({
    budgetGuard: cachedBudgetGuard,
    rateLimiter: cachedIntakeLimiter,
    openAiApiKey: env.OPENAI_API_KEY,
    openAiModel: env.OPENAI_MODEL,
    allowedOriginsEnv: env.ALLOWED_ORIGINS,
  });
}
