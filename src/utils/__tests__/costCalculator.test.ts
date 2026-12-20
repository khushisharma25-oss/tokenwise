import { describe, expect, it } from 'vitest';
import type { LLMModelPricing } from '../../types/pricing';
import {
  calculateInputCost,
  calculateMonthlyCost,
  calculateOutputCost,
  calculateRequestCost,
  compareModelsForWorkload,
  formatTokenRateUsd,
  formatUsd,
} from '../costCalculator';

const SAMPLE_MODEL: LLMModelPricing = {
  provider: 'openai',
  providerDisplayName: 'OpenAI',
  modelId: 'gpt-6.2-sol',
  displayName: 'GPT-6.2 Sol',
  inputPricePer1M: 2.0,
  outputPricePer1M: 10.0,
  cachedInputPricePer1M: 0.1,
  contextWindow: 1_050_000,
  qualityTier: 'mid-tier',
  qualityTierProvisional: true,
  pricingSourceUrl: 'https://openai.com/api/pricing/',
  dateVerified: '2026-12-15',
};

const BUDGET_MODEL: LLMModelPricing = {
  provider: 'groq',
  providerDisplayName: 'Groq (Open-Weight)',
  modelId: 'openai/gpt-oss-20b',
  displayName: 'GPT-OSS 20B (Groq)',
  inputPricePer1M: 0.075,
  outputPricePer1M: 0.3,
  cachedInputPricePer1M: 0.0375,
  contextWindow: 131_072,
  qualityTier: 'smallest',
  qualityTierProvisional: true,
  pricingSourceUrl: 'https://groq.com/pricing',
  dateVerified: '2026-12-15',
};

describe('calculateInputCost', () => {
  it('computes exact USD input cost for 1M tokens and fractional token counts', () => {
    expect(calculateInputCost(1_000_000, 2.0)).toBeCloseTo(2.0, 10);
    expect(calculateInputCost(2_500, 2.0)).toBeCloseTo(0.005, 10);
    expect(calculateInputCost(1_000, 0.075)).toBeCloseTo(0.000075, 10);
  });

  it('returns 0 when input tokens or price is 0', () => {
    expect(calculateInputCost(0, 8.0)).toBe(0);
    expect(calculateInputCost(5_000, 0)).toBe(0);
  });
});

describe('calculateOutputCost', () => {
  it('computes exact USD output cost for 1M tokens and fractional token counts', () => {
    expect(calculateOutputCost(1_000_000, 10.0)).toBeCloseTo(10.0, 10);
    expect(calculateOutputCost(500, 10.0)).toBeCloseTo(0.005, 10);
    expect(calculateOutputCost(400, 0.3)).toBeCloseTo(0.00012, 10);
  });

  it('returns 0 when output tokens or price is 0', () => {
    expect(calculateOutputCost(0, 40.0)).toBe(0);
    expect(calculateOutputCost(1_500, 0)).toBe(0);
  });
});

describe('calculateRequestCost (combined & zero-token requests)', () => {
  it('computes input, output, and combined total cost accurately', () => {
    const result = calculateRequestCost(SAMPLE_MODEL, {
      inputTokens: 2_000,
      outputTokens: 500,
    });

    // 2,000 * $2/1M = $0.004; 500 * $10/1M = $0.005; total = $0.009
    expect(result.inputCost).toBeCloseTo(0.004, 10);
    expect(result.outputCost).toBeCloseTo(0.005, 10);
    expect(result.totalCost).toBeCloseTo(0.009, 10);
  });

  it('handles zero-token requests cleanly', () => {
    const bothZero = calculateRequestCost(SAMPLE_MODEL, {
      inputTokens: 0,
      outputTokens: 0,
    });
    expect(bothZero).toEqual({ inputCost: 0, outputCost: 0, totalCost: 0 });

    const inputOnly = calculateRequestCost(SAMPLE_MODEL, {
      inputTokens: 1_000,
      outputTokens: 0,
    });
    expect(inputOnly.inputCost).toBeCloseTo(0.002, 10);
    expect(inputOnly.outputCost).toBe(0);
    expect(inputOnly.totalCost).toBeCloseTo(0.002, 10);

    const outputOnly = calculateRequestCost(SAMPLE_MODEL, {
      inputTokens: 0,
      outputTokens: 1_000,
    });
    expect(outputOnly.inputCost).toBe(0);
    expect(outputOnly.outputCost).toBeCloseTo(0.01, 10);
    expect(outputOnly.totalCost).toBeCloseTo(0.01, 10);
  });
});

describe('calculateMonthlyCost', () => {
  it('calculates daily and 30-day monthly costs accurately', () => {
    const monthly = calculateMonthlyCost(SAMPLE_MODEL, {
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 500,
      requestsPerDay: 1_000,
    });

    // $0.009/req * 1,000/day = $9.00/day; * 30 days = $270.00/mo
    expect(monthly.daysPerMonth).toBe(30);
    expect(monthly.monthlyRequests).toBe(30_000);
    expect(monthly.dailyCost).toBeCloseTo(9.0, 10);
    expect(monthly.monthlyInputCost).toBeCloseTo(120.0, 10);
    expect(monthly.monthlyOutputCost).toBeCloseTo(150.0, 10);
    expect(monthly.monthlyTotalCost).toBeCloseTo(270.0, 10);
  });

  it('supports custom daysPerMonth and zero requestsPerDay', () => {
    const febMonthly = calculateMonthlyCost(SAMPLE_MODEL, {
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 500,
      requestsPerDay: 100,
      daysPerMonth: 28,
    });
    // Per request: $0.002 + $0.005 = $0.007; * 2,800 = $19.60
    expect(febMonthly.monthlyRequests).toBe(2_800);
    expect(febMonthly.monthlyTotalCost).toBeCloseTo(19.6, 10);

    const idle = calculateMonthlyCost(SAMPLE_MODEL, {
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 500,
      requestsPerDay: 0,
    });
    expect(idle.dailyCost).toBe(0);
    expect(idle.monthlyTotalCost).toBe(0);
  });

  it('compares multiple models sorted by ascending monthly total cost', () => {
    const ranked = compareModelsForWorkload([SAMPLE_MODEL, BUDGET_MODEL], {
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 500,
      requestsPerDay: 1_000,
    });

    expect(ranked).toHaveLength(2);
    expect(ranked[0].model.modelId).toBe(BUDGET_MODEL.modelId);
    expect(ranked[1].model.modelId).toBe(SAMPLE_MODEL.modelId);
    expect(ranked[0].monthlyCost.monthlyTotalCost).toBeLessThan(
      ranked[1].monthlyCost.monthlyTotalCost
    );
  });
});

describe('Invalid input validation', () => {
  it('throws RangeError for negative token counts', () => {
    expect(() => calculateInputCost(-1, 2.0)).toThrow(RangeError);
    expect(() => calculateOutputCost(-50, 10.0)).toThrow(RangeError);
    expect(() =>
      calculateRequestCost(SAMPLE_MODEL, { inputTokens: -10, outputTokens: 100 })
    ).toThrow(RangeError);
  });

  it('throws RangeError for NaN or Infinity inputs', () => {
    expect(() => calculateInputCost(Number.NaN, 2.0)).toThrow(RangeError);
    expect(() => calculateOutputCost(Number.POSITIVE_INFINITY, 10.0)).toThrow(RangeError);
    expect(() => calculateInputCost(1_000, Number.NEGATIVE_INFINITY)).toThrow(RangeError);
  });

  it('throws RangeError for invalid monthly workload parameters or negative model rates', () => {
    expect(() =>
      calculateMonthlyCost(SAMPLE_MODEL, {
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        requestsPerDay: -5,
      })
    ).toThrow(RangeError);

    expect(() =>
      calculateMonthlyCost(SAMPLE_MODEL, {
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        requestsPerDay: 100,
        daysPerMonth: 0,
      })
    ).toThrow(RangeError);

    expect(() =>
      calculateRequestCost(
        { ...SAMPLE_MODEL, inputPricePer1M: -1 },
        { inputTokens: 100, outputTokens: 100 }
      )
    ).toThrow(RangeError);
  });
});

describe('formatUsd and formatTokenRateUsd', () => {
  it('formats zero, micro-costs, and standard USD values cleanly', () => {
    expect(formatUsd(0)).toBe('$0.00');
    expect(formatUsd(0.000045)).toBe('$0.000045');
    expect(formatUsd(0.0045)).toBe('$0.0045');
    expect(formatUsd(270)).toBe('$270.00');
    expect(() => formatUsd(-1)).toThrow(RangeError);
  });

  it('preserves sub-cent precision for per-1M token rates', () => {
    expect(formatTokenRateUsd(0)).toBe('$0.00');
    expect(formatTokenRateUsd(2)).toBe('$2.00');
    expect(formatTokenRateUsd(0.075)).toBe('$0.075');
    expect(formatTokenRateUsd(0.0375)).toBe('$0.0375');
    expect(formatTokenRateUsd(0.006)).toBe('$0.006');
  });
});
