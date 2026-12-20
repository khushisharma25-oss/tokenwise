import { describe, expect, it } from 'vitest';
import { LLM_PRICING_DATASET } from '../../data/llmPricing';
import {
  addComparedModelId,
  computeModelPriceDifferences,
  findModelById,
  getModelsByProvider,
  toggleComparedModelId,
} from '../comparatorHelpers';

describe('Model selection helpers', () => {
  it('filters models accurately by provider and finds models by ID', () => {
    const openaiModels = getModelsByProvider(LLM_PRICING_DATASET, 'openai');
    expect(openaiModels.length).toBeGreaterThanOrEqual(3);
    expect(openaiModels.every((m) => m.provider === 'openai')).toBe(true);

    const luna = findModelById(LLM_PRICING_DATASET, 'gpt-6-luna');
    expect(luna?.displayName).toBe('GPT-6 Luna');
    expect(findModelById(LLM_PRICING_DATASET, 'non-existent')).toBeUndefined();
  });

  it('adds and toggles up to 3 compared models safely', () => {
    let ids = addComparedModelId([], 'gpt-6.3-astra');
    ids = addComparedModelId(ids, 'claude-sonnet-5-5');
    ids = addComparedModelId(ids, 'gemini-3.8-flash');
    expect(ids).toEqual(['gpt-6.3-astra', 'claude-sonnet-5-5', 'gemini-3.8-flash']);

    // Duplicate add should be a no-op
    expect(addComparedModelId(ids, 'claude-sonnet-5-5')).toEqual(ids);

    // Adding a 4th model replaces the oldest slot
    const rotated = addComparedModelId(ids, 'deepseek-flash');
    expect(rotated).toEqual(['claude-sonnet-5-5', 'gemini-3.8-flash', 'deepseek-flash']);

    // Toggle removes existing model
    expect(toggleComparedModelId(rotated, 'gemini-3.8-flash')).toEqual([
      'claude-sonnet-5-5',
      'deepseek-flash',
    ]);
  });
});

describe('Multiple model comparison calculations', () => {
  it('computes price differences and multipliers relative to lowest-cost model', () => {
    const models = [
      findModelById(LLM_PRICING_DATASET, 'gpt-6.3-astra')!, // $8 / $40
      findModelById(LLM_PRICING_DATASET, 'gpt-6.2-sol')!, // $2 / $10
      findModelById(LLM_PRICING_DATASET, 'gpt-6-luna')!, // $0.10 / $0.50
    ];

    const metrics = computeModelPriceDifferences(models);
    expect(metrics).toHaveLength(3);

    // Cheapest model (GPT-6 Luna)
    expect(metrics[2].isCheapestInput).toBe(true);
    expect(metrics[2].isCheapestOutput).toBe(true);
    expect(metrics[2].inputDeltaPer1M).toBe(0);
    expect(metrics[2].outputDeltaPer1M).toBe(0);
    expect(metrics[2].inputMultiplierVsCheapest).toBeCloseTo(1, 5);

    // Flagship (GPT-6.3 Astra): $8.00 vs $0.10 => +$7.90, 80x
    expect(metrics[0].isCheapestInput).toBe(false);
    expect(metrics[0].inputDeltaPer1M).toBeCloseTo(7.9, 5);
    expect(metrics[0].outputDeltaPer1M).toBeCloseTo(39.5, 5);
    expect(metrics[0].inputMultiplierVsCheapest).toBeCloseTo(80, 5);
    expect(metrics[0].outputMultiplierVsCheapest).toBeCloseTo(80, 5);
  });

  it('handles empty model comparison list cleanly', () => {
    expect(computeModelPriceDifferences([])).toEqual([]);
  });
});
