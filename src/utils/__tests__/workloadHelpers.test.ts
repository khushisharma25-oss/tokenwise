import { describe, expect, it } from 'vitest';
import { LLM_PRICING_DATASET } from '../../data/llmPricing';
import { findModelById } from '../comparatorHelpers';
import {
  calculateWorkloadLineCost,
  summarizeWorkloadLines,
  validateWorkloadNumericInputs,
} from '../costCalculator';
import {
  createEditableWorkloadLine,
  evaluateAllWorkloadLines,
  evaluateWorkloadLine,
  getNextNumberedWorkloadName,
  getUniqueWorkloadName,
  isValidStoredWorkloadLines,
} from '../workloadHelpers';

describe('Monthly workload line calculations', () => {
  it('computes monthly input volume, output volume, input cost, output cost, total monthly and annual cost', () => {
    const model = findModelById(LLM_PRICING_DATASET, 'gpt-6.2-sol')!; // $2/1M in, $10/1M out
    const result = calculateWorkloadLineCost(model, {
      id: 'line-1',
      name: 'Support Bot',
      provider: 'openai',
      modelId: model.modelId,
      monthlyRequests: 100_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
    });

    // Input: 100k * 2000 = 200,000,000 tokens => 200 * $2 = $400
    // Output: 100k * 500 = 50,000,000 tokens => 50 * $10 = $500
    // Total monthly = $900; Annual = $10,800
    expect(result.monthlyInputTokens).toBe(200_000_000);
    expect(result.monthlyOutputTokens).toBe(50_000_000);
    expect(result.monthlyTotalTokens).toBe(250_000_000);
    expect(result.monthlyInputCost).toBeCloseTo(400, 10);
    expect(result.monthlyOutputCost).toBeCloseTo(500, 10);
    expect(result.monthlyTotalCost).toBeCloseTo(900, 10);
    expect(result.estimatedAnnualCost).toBeCloseTo(10_800, 10);
    expect(result.exceedsContextWindow).toBe(false);
  });

  it('aggregates multiple workload lines into combined monthly & annual totals', () => {
    const line1 = createEditableWorkloadLine({
      id: 'w1',
      name: 'Line 1',
      provider: 'openai',
      modelId: 'gpt-6.2-sol', // $2 / $10
      monthlyRequestsRaw: '100000',
      avgInputTokensRaw: '1000', // 100M in => $200
      avgOutputTokensRaw: '500', // 50M out => $500
    });

    const line2 = createEditableWorkloadLine({
      id: 'w2',
      name: 'Line 2',
      provider: 'openai',
      modelId: 'gpt-6-luna', // $0.10 / $0.50
      monthlyRequestsRaw: '1000000',
      avgInputTokensRaw: '500', // 500M in => $50
      avgOutputTokensRaw: '100', // 100M out => $50
    });

    const { evaluated, summary, invalidLineCount } = evaluateAllWorkloadLines([
      line1,
      line2,
    ]);

    expect(invalidLineCount).toBe(0);
    expect(evaluated).toHaveLength(2);
    expect(summary.lineCount).toBe(2);
    expect(summary.totalMonthlyRequests).toBe(1_100_000);
    expect(summary.totalMonthlyInputCost).toBeCloseTo(250, 10);
    expect(summary.totalMonthlyOutputCost).toBeCloseTo(550, 10);
    expect(summary.totalMonthlyCost).toBeCloseTo(800, 10);
    expect(summary.estimatedAnnualCost).toBeCloseTo(9_600, 10);
  });

  it('handles empty workloads safely with zero summaries', () => {
    expect(summarizeWorkloadLines([])).toEqual({
      lineCount: 0,
      totalMonthlyRequests: 0,
      totalMonthlyInputTokens: 0,
      totalMonthlyOutputTokens: 0,
      totalMonthlyTokens: 0,
      totalMonthlyInputCost: 0,
      totalMonthlyOutputCost: 0,
      totalMonthlyCost: 0,
      estimatedAnnualCost: 0,
    });

    const emptyEval = evaluateAllWorkloadLines([]);
    expect(emptyEval.evaluated).toEqual([]);
    expect(emptyEval.invalidLineCount).toBe(0);
    expect(emptyEval.summary.totalMonthlyCost).toBe(0);
  });
});

describe('Workload validation and invalid inputs', () => {
  it('flags negative, empty, non-numeric, and fractional inputs safely', () => {
    const errors = validateWorkloadNumericInputs(
      {
        monthlyRequests: '-50',
        avgInputTokens: 'abc',
        avgOutputTokens: '',
      },
      128_000
    );

    expect(errors.monthlyRequests).toBeDefined();
    expect(errors.avgInputTokens).toBeDefined();
    expect(errors.avgOutputTokens).toBeDefined();

    const decimalErr = validateWorkloadNumericInputs({
      monthlyRequests: '10.5',
      avgInputTokens: '100',
      avgOutputTokens: '50',
    });
    expect(decimalErr.monthlyRequests).toBeDefined();
    expect(decimalErr.avgInputTokens).toBeUndefined();
  });

  it('excludes invalid lines from combined totals while preserving valid lines', () => {
    const valid = createEditableWorkloadLine({
      id: 'valid',
      provider: 'openai',
      modelId: 'gpt-6-luna',
      monthlyRequestsRaw: '100000',
      avgInputTokensRaw: '1000', // $10
      avgOutputTokensRaw: '0',
    });
    const invalid = createEditableWorkloadLine({
      id: 'invalid',
      provider: 'openai',
      modelId: 'gpt-6-luna',
      monthlyRequestsRaw: '-1',
      avgInputTokensRaw: '1000',
      avgOutputTokensRaw: '500',
    });

    const { evaluated, summary, invalidLineCount } = evaluateAllWorkloadLines([
      valid,
      invalid,
    ]);

    expect(invalidLineCount).toBe(1);
    expect(evaluated[1].hasBlockingErrors).toBe(true);
    expect(evaluated[1].result).toBeNull();
    expect(summary.lineCount).toBe(1);
    expect(summary.totalMonthlyCost).toBeCloseTo(10, 10);
  });

  it('warns when combined tokens exceed model context window', () => {
    const line = createEditableWorkloadLine({
      provider: 'groq',
      modelId: 'openai/gpt-oss-20b', // 131,072 context
      monthlyRequestsRaw: '100',
      avgInputTokensRaw: '130000',
      avgOutputTokensRaw: '5000',
    });

    const evaluated = evaluateWorkloadLine(line);
    expect(evaluated.hasBlockingErrors).toBe(false);
    expect(evaluated.errors.contextWarning).toContain('exceed');
    expect(evaluated.result?.exceedsContextWindow).toBe(true);
  });

  it('rejects malformed localStorage payloads safely', () => {
    expect(isValidStoredWorkloadLines(null)).toBe(false);
    expect(isValidStoredWorkloadLines('bad')).toBe(false);
    expect(isValidStoredWorkloadLines([{ id: '1', provider: 'unknown-provider' }])).toBe(
      false
    );
    expect(isValidStoredWorkloadLines([createEditableWorkloadLine()])).toBe(true);
  });

  it('generates unique workload names without collisions after deletions', () => {
    const existing = [
      createEditableWorkloadLine({ id: '1', name: 'Workload #1' }),
      createEditableWorkloadLine({ id: '2', name: 'Workload #3' }),
      createEditableWorkloadLine({ id: '3', name: 'Customer Support' }),
    ];

    expect(getNextNumberedWorkloadName(existing)).toBe('Workload #2');
    expect(getUniqueWorkloadName(existing, 'Customer Support')).toBe(
      'Customer Support (2)'
    );
    expect(getUniqueWorkloadName(existing, 'Content Generation')).toBe(
      'Content Generation'
    );
  });

  it('rejects extreme numeric inputs that would overflow calculations', () => {
    const overflow = validateWorkloadNumericInputs({
      monthlyRequests: '9999999999999',
      avgInputTokens: '100',
      avgOutputTokens: '100',
    });
    expect(overflow.monthlyRequests).toBeDefined();
  });

  it('falls back to a model matching the selected provider when modelId is mismatched', () => {
    const mismatched = createEditableWorkloadLine({
      provider: 'anthropic',
      modelId: 'gpt-6-luna',
    });
    const evaluated = evaluateWorkloadLine(mismatched);
    expect(evaluated.model.provider).toBe('anthropic');
  });
});
