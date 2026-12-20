import { describe, expect, it } from 'vitest';
import { LLM_PRICING_DATASET } from '../../data/llmPricing';
import {
  createEmptyEditableWorkload,
  parseDescriptionToExtractedWorkload,
  parseEditableExtractedWorkload,
  validateEditableExtractedWorkload,
} from '../intakeHelpers';
import { analyzeAndRecommendModels } from '../routingEngine';

describe('Stage 4 plain-English rule-based parser', () => {
  it('extracts application type, traffic, tokens, budget, and latency from description', () => {
    const extracted = parseDescriptionToExtractedWorkload(
      'We run a customer support bot handling 150,000 requests per month with 2,000 input tokens and 500 output tokens. Monthly budget is $150 and we need low latency and cost-effective pricing.'
    );

    expect(extracted.applicationType).toBe('customer-support');
    expect(extracted.monthlyRequests).toBe(150_000);
    expect(extracted.inputTokensPerRequest).toBe(2_000);
    expect(extracted.outputTokensPerRequest).toBe(500);
    expect(extracted.monthlyBudgetUsd).toBe(150);
    expect(extracted.latencyRequirement).toBe('low');
    expect(extracted.budgetPreference).toBe('cost-effective');
  });

  it('supports shorthand k/m suffixes for requests and tokens', () => {
    const extracted = parseDescriptionToExtractedWorkload(
      'Content generation pipeline with 50k requests/month, 1.5k input tokens, 800 output tokens, batch processing.'
    );

    expect(extracted.applicationType).toBe('content-generation');
    expect(extracted.monthlyRequests).toBe(50_000);
    expect(extracted.inputTokensPerRequest).toBe(1_500);
    expect(extracted.outputTokensPerRequest).toBe(800);
    expect(extracted.latencyRequirement).toBe('batch');
  });
});

describe('Stage 4 form validation and parsing', () => {
  it('validates numeric bounds and optional budget field', () => {
    const empty = createEmptyEditableWorkload();
    expect(validateEditableExtractedWorkload(empty)).toEqual({});

    const parsed = parseEditableExtractedWorkload({
      ...empty,
      monthlyBudgetRaw: '',
    });
    expect(parsed?.monthlyBudgetUsd).toBeNull();

    const invalid = validateEditableExtractedWorkload({
      ...empty,
      workloadName: '  ',
      monthlyBudgetRaw: '-20',
    });
    expect(invalid.workloadName).toBeDefined();
    expect(invalid.monthlyBudget).toBeDefined();
  });
});

describe('Stage 4 rule-based routing and recommendation engine', () => {
  it('recommends 3 distinct models with deterministic costs, explanations, and flagship savings', () => {
    const analysis = analyzeAndRecommendModels(
      {
        workloadName: 'Customer Support Triage',
        description: '',
        applicationType: 'customer-support',
        monthlyRequests: 100_000,
        inputTokensPerRequest: 1_500,
        outputTokensPerRequest: 400,
        monthlyBudgetUsd: 100,
        budgetPreference: 'cost-effective',
        latencyRequirement: 'low',
        qualityRequirement: 'basic',
      },
      LLM_PRICING_DATASET,
      'rule-based'
    );

    expect(analysis.mode).toBe('rule-based');
    expect(analysis.recommendations).toHaveLength(3);

    const ids = new Set(analysis.recommendations.map((r) => r.model.modelId));
    expect(ids.size).toBe(3);

    const top = analysis.recommendations[0];
    expect(top.roleLabel).toBe('Best Overall Match');
    expect(top.withinBudget).toBe(true);
    expect(top.reasons.length).toBeGreaterThanOrEqual(2);
    expect(top.savingsVsFlagshipUsd).toBeGreaterThan(0);
    expect(top.costBreakdown.estimatedAnnualCost).toBeCloseTo(
      top.costBreakdown.monthlyTotalCost * 12,
      8
    );
  });

  it('favors ultra-low latency models when ultra-low latency is required', () => {
    const analysis = analyzeAndRecommendModels(
      {
        workloadName: 'Real-Time Voice Router',
        description: '',
        applicationType: 'classification-routing',
        monthlyRequests: 500_000,
        inputTokensPerRequest: 600,
        outputTokensPerRequest: 100,
        monthlyBudgetUsd: 100,
        budgetPreference: 'cost-effective',
        latencyRequirement: 'ultra-low',
        qualityRequirement: 'basic',
      },
      LLM_PRICING_DATASET,
      'rule-based'
    );

    expect(analysis.recommendations[0].estimatedLatencyTier).toBe('ultra-low');
    expect(analysis.recommendations[0].model.provider).toBe('groq');
  });

  it('favors flagship models when frontier quality and performance-first are requested', () => {
    const analysis = analyzeAndRecommendModels(
      {
        workloadName: 'Complex Legal & Code Reasoning',
        description: '',
        applicationType: 'complex-reasoning',
        monthlyRequests: 10_000,
        inputTokensPerRequest: 4_000,
        outputTokensPerRequest: 1_500,
        monthlyBudgetUsd: null,
        budgetPreference: 'performance-first',
        latencyRequirement: 'standard',
        qualityRequirement: 'frontier',
      },
      LLM_PRICING_DATASET,
      'rule-based'
    );

    expect(analysis.recommendations[0].model.qualityTier).toBe('flagship');
    expect(analysis.recommendations.some((r) => r.savingsVsPrimaryUsd > 0)).toBe(true);
  });

  it('excludes models whose context window is smaller than total tokens per request', () => {
    const analysis = analyzeAndRecommendModels(
      {
        workloadName: 'Long Document Synthesis',
        description: '',
        applicationType: 'rag-qa',
        monthlyRequests: 1_000,
        inputTokensPerRequest: 300_000,
        outputTokensPerRequest: 10_000,
        monthlyBudgetUsd: null,
        budgetPreference: 'balanced',
        latencyRequirement: 'standard',
        qualityRequirement: 'high',
      },
      LLM_PRICING_DATASET,
      'rule-based'
    );

    expect(
      analysis.recommendations.every((r) => !r.costBreakdown.exceedsContextWindow)
    ).toBe(true);
    expect(analysis.recommendations.every((r) => r.model.contextWindow >= 310_000)).toBe(
      true
    );
  });
});
