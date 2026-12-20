import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createAIIntakeHandler } from '../handlers/aiIntakeHandler';
import {
  createLLMBudgetGuard,
  HARD_DAILY_LLM_SPEND_LIMIT_USD,
  resolveEffectiveDailyLimitUsd,
} from '../lib/llmBudget';
import { createSlidingWindowRateLimiter } from '../lib/rateLimit';

describe('Stage 5 hard $5/day LLM spend protection', () => {
  it('never allows env config to raise the daily limit above $5.00 USD', () => {
    expect(resolveEffectiveDailyLimitUsd(undefined)).toBe(HARD_DAILY_LLM_SPEND_LIMIT_USD);
    expect(resolveEffectiveDailyLimitUsd('100')).toBe(5.0);
    expect(resolveEffectiveDailyLimitUsd('5.01')).toBe(5.0);
    expect(resolveEffectiveDailyLimitUsd('2.5')).toBe(2.5);
    expect(resolveEffectiveDailyLimitUsd('-10')).toBe(5.0);
    expect(resolveEffectiveDailyLimitUsd('invalid')).toBe(5.0);
  });

  it('blocks upstream LLM calls with 429 once $5.00 daily cap is reached', async () => {
    const budgetGuard = createLLMBudgetGuard({
      supabaseAdmin: null,
      now: () => new Date('2026-12-20T12:00:00.000Z'),
    });

    const callLLM = vi.fn().mockResolvedValue({
      extracted: {
        workloadName: 'Support Bot',
        monthlyRequests: 10000,
        inputTokensPerRequest: 800,
        outputTokensPerRequest: 300,
        preferredQualityTier: 'mid-tier',
        budgetPreference: 'balanced',
      },
      actualCostUsd: 2.6,
    });

    const handler = createAIIntakeHandler({
      budgetGuard,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 }),
      reservationCostUsd: 2.5,
      callLLM,
    });

    const req = {
      method: 'POST',
      headers: {},
      clientIp: '127.0.0.1',
      body: { description: 'Customer support chatbot handling 10,000 requests per month.' },
    };

    const first = await handler(req);
    expect(first.status).toBe(200);
    expect(callLLM).toHaveBeenCalledTimes(1);

    // Committed is now $2.60; reserving another $2.50 would reach $5.10 > $5.00 cap
    const second = await handler(req);
    expect(second.status).toBe(429);
    expect(second.body.error).toBe('DAILY_BUDGET_EXCEEDED');
    expect(second.body.resetsAtUtc).toBe('2026-12-21T00:00:00.000Z');
    expect(callLLM).toHaveBeenCalledTimes(1);
  });

  it('fails closed (503) if Supabase budget RPC fails', async () => {
    const mockAdmin = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'db offline' } }),
    } as unknown as SupabaseClient;

    const budgetGuard = createLLMBudgetGuard({ supabaseAdmin: mockAdmin });
    const callLLM = vi.fn();

    const handler = createAIIntakeHandler({
      budgetGuard,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 }),
      callLLM,
    });

    const res = await handler({
      method: 'POST',
      headers: {},
      clientIp: '127.0.0.1',
      body: { description: 'Document summarization pipeline with 50k monthly requests.' },
    });

    expect(res.status).toBe(503);
    expect(res.body.error).toBe('BUDGET_CHECK_FAILED');
    expect(callLLM).not.toHaveBeenCalled();
  });

  it('returns 503 honestly when no OPENAI_API_KEY is configured', async () => {
    const budgetGuard = createLLMBudgetGuard({ supabaseAdmin: null });
    const handler = createAIIntakeHandler({
      budgetGuard,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 }),
      openAiApiKey: undefined,
    });

    const res = await handler({
      method: 'POST',
      headers: {},
      clientIp: '127.0.0.1',
      body: { description: 'Internal RAG assistant answering engineering questions.' },
    });

    expect(res.status).toBe(503);
    expect(res.body.error).toBe('LLM_NOT_CONFIGURED');
  });
});
