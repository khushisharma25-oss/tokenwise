import { describe, expect, it } from 'vitest';
import { LLM_PRICING_DATASET, PROVIDER_METADATA } from '../llmPricing';
import type { LLMProviderId } from '../../types/pricing';

const REQUIRED_PROVIDERS: LLMProviderId[] = [
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'groq',
];

describe('LLM_PRICING_DATASET integrity', () => {
  it('covers all six required providers', () => {
    const providersInDataset = new Set(LLM_PRICING_DATASET.map((m) => m.provider));
    for (const provider of REQUIRED_PROVIDERS) {
      expect(providersInDataset.has(provider)).toBe(true);
      expect(PROVIDER_METADATA[provider].officialPricingUrl).toMatch(/^https:\/\//);
    }
  });

  it('has valid non-negative rates, unique model IDs, verified metadata, and provisional quality tiers', () => {
    const seenIds = new Set<string>();

    for (const model of LLM_PRICING_DATASET) {
      expect(model.modelId.trim().length).toBeGreaterThan(0);
      expect(seenIds.has(`${model.provider}:${model.modelId}`)).toBe(false);
      seenIds.add(`${model.provider}:${model.modelId}`);

      expect(model.displayName.trim().length).toBeGreaterThan(0);
      expect(model.inputPricePer1M).toBeGreaterThanOrEqual(0);
      expect(model.outputPricePer1M).toBeGreaterThanOrEqual(0);
      expect(model.contextWindow).toBeGreaterThan(0);
      expect(model.qualityTierProvisional).toBe(true);
      expect(model.pricingSourceUrl).toMatch(/^https:\/\//);
      expect(model.dateVerified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('includes flagship and smallest models for every provider', () => {
    for (const provider of REQUIRED_PROVIDERS) {
      const models = LLM_PRICING_DATASET.filter((m) => m.provider === provider);
      const tiers = new Set(models.map((m) => m.qualityTier));
      expect(tiers.has('flagship')).toBe(true);
      expect(tiers.has('smallest')).toBe(true);
    }
  });
});
