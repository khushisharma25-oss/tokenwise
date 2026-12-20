import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Absolute hard ceiling for daily LLM API spending across the entire TokenWise backend.
 * Environment variables may LOWER this cap, never raise it above $5.00 USD / UTC day.
 */
export const HARD_DAILY_LLM_SPEND_LIMIT_USD = 5.0;

/**
 * Default conservative cost reservation for a single structured AI intake call.
 * Example baseline: up to ~4,000 input chars (~1,200 tokens) + system prompt + ~600 output tokens
 * reserved at conservative upper-bound pricing before calling the provider API.
 */
export const DEFAULT_RESERVATION_COST_USD = 0.025;

export interface BudgetReservationResult {
  allowed: boolean;
  reason?: 'DAILY_BUDGET_EXCEEDED' | 'BUDGET_STORE_ERROR';
  usageDateUtc: string;
  limitUsd: number;
  committedUsd: number;
  remainingUsd: number;
  reservedCostUsd: number;
  backend: 'supabase' | 'in-memory';
}

export interface LLMBudgetGuard {
  reserve: (estimatedCostUsd?: number) => Promise<BudgetReservationResult>;
  settle: (
    usageDateUtc: string,
    reservedCostUsd: number,
    actualCostUsd: number
  ) => Promise<void>;
}

/**
 * Computes effective daily limit capped strictly at HARD_DAILY_LLM_SPEND_LIMIT_USD ($5.00).
 */
export function resolveEffectiveDailyLimitUsd(envOverride?: string): number {
  if (!envOverride || !envOverride.trim()) {
    return HARD_DAILY_LLM_SPEND_LIMIT_USD;
  }
  const parsed = Number(envOverride);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return HARD_DAILY_LLM_SPEND_LIMIT_USD;
  }
  return Math.min(parsed, HARD_DAILY_LLM_SPEND_LIMIT_USD);
}

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Calculates conservative upper-bound USD cost for a request from token counts
 * and per-1M token prices.
 */
export function estimateRequestCostUsd(
  inputTokens: number,
  maxOutputTokens: number,
  inputPricePer1MUsd: number,
  outputPricePer1MUsd: number
): number {
  const inputCost = (Math.max(0, inputTokens) / 1_000_000) * Math.max(0, inputPricePer1MUsd);
  const outputCost =
    (Math.max(0, maxOutputTokens) / 1_000_000) * Math.max(0, outputPricePer1MUsd);
  // Round up to 6 decimals to avoid under-reserving
  return Math.ceil((inputCost + outputCost) * 1_000_000) / 1_000_000;
}

interface MemoryBudgetEntry {
  reservedUsd: number;
  spentUsd: number;
  requestCount: number;
}

/**
 * Creates a server-side daily LLM spend guard enforcing the hard $5.00/day cap.
 * - Uses Supabase RPC (`reserve_llm_budget` / `settle_llm_budget`) when a service-role client
 *   is provided so limits hold atomically across concurrent serverless invocations.
 * - Fails CLOSED if the Supabase budget store returns an error (never bypasses the $5 cap).
 * - Falls back to process-memory tracking only when Supabase service-role credentials are absent
 *   (e.g. local dev without DB).
 */
export function createLLMBudgetGuard(options: {
  supabaseAdmin: SupabaseClient | null;
  configuredLimitEnv?: string;
  now?: () => Date;
}): LLMBudgetGuard {
  const limitUsd = resolveEffectiveDailyLimitUsd(options.configuredLimitEnv);
  const now = options.now ?? (() => new Date());
  const memoryStore = new Map<string, MemoryBudgetEntry>();

  return {
    async reserve(
      estimatedCostUsd: number = DEFAULT_RESERVATION_COST_USD
    ): Promise<BudgetReservationResult> {
      const usageDateUtc = getUtcDateKey(now());
      const safeEstimate = Math.max(0, estimatedCostUsd);

      if (options.supabaseAdmin) {
        try {
          const { data, error } = await options.supabaseAdmin.rpc('reserve_llm_budget', {
            p_usage_date: usageDateUtc,
            p_estimated_cost_usd: safeEstimate,
            p_daily_limit_usd: limitUsd,
          });

          if (error || !Array.isArray(data) || data.length === 0) {
            // Fail closed: do NOT invoke paid LLM APIs if budget verification fails
            return {
              allowed: false,
              reason: 'BUDGET_STORE_ERROR',
              usageDateUtc,
              limitUsd,
              committedUsd: limitUsd,
              remainingUsd: 0,
              reservedCostUsd: 0,
              backend: 'supabase',
            };
          }

          const row = data[0] as {
            allowed: boolean;
            effective_limit_usd: number | string;
            total_committed_usd: number | string;
            remaining_usd: number | string;
          };

          const allowed = Boolean(row.allowed);
          return {
            allowed,
            reason: allowed ? undefined : 'DAILY_BUDGET_EXCEEDED',
            usageDateUtc,
            limitUsd: Number(row.effective_limit_usd),
            committedUsd: Number(row.total_committed_usd),
            remainingUsd: Number(row.remaining_usd),
            reservedCostUsd: allowed ? safeEstimate : 0,
            backend: 'supabase',
          };
        } catch {
          return {
            allowed: false,
            reason: 'BUDGET_STORE_ERROR',
            usageDateUtc,
            limitUsd,
            committedUsd: limitUsd,
            remainingUsd: 0,
            reservedCostUsd: 0,
            backend: 'supabase',
          };
        }
      }

      // In-memory fallback (single instance / local dev without Supabase admin key)
      const current = memoryStore.get(usageDateUtc) ?? {
        reservedUsd: 0,
        spentUsd: 0,
        requestCount: 0,
      };
      const committed = current.reservedUsd + current.spentUsd;

      if (committed + safeEstimate > limitUsd) {
        return {
          allowed: false,
          reason: 'DAILY_BUDGET_EXCEEDED',
          usageDateUtc,
          limitUsd,
          committedUsd: committed,
          remainingUsd: Math.max(0, limitUsd - committed),
          reservedCostUsd: 0,
          backend: 'in-memory',
        };
      }

      current.reservedUsd += safeEstimate;
      current.requestCount += 1;
      memoryStore.set(usageDateUtc, current);

      const newCommitted = current.reservedUsd + current.spentUsd;
      return {
        allowed: true,
        usageDateUtc,
        limitUsd,
        committedUsd: newCommitted,
        remainingUsd: Math.max(0, limitUsd - newCommitted),
        reservedCostUsd: safeEstimate,
        backend: 'in-memory',
      };
    },

    async settle(
      usageDateUtc: string,
      reservedCostUsd: number,
      actualCostUsd: number
    ): Promise<void> {
      const safeReserved = Math.max(0, reservedCostUsd);
      const safeActual = Math.max(0, actualCostUsd);

      if (options.supabaseAdmin) {
        try {
          await options.supabaseAdmin.rpc('settle_llm_budget', {
            p_usage_date: usageDateUtc,
            p_reserved_cost_usd: safeReserved,
            p_actual_cost_usd: safeActual,
          });
        } catch {
          // Intentionally retain reservation conservatively on settlement failure
        }
        return;
      }

      const current = memoryStore.get(usageDateUtc);
      if (!current) return;
      current.reservedUsd = Math.max(0, current.reservedUsd - safeReserved);
      current.spentUsd += safeActual;
      memoryStore.set(usageDateUtc, current);
    },
  };
}
