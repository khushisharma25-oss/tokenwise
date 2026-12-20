import type { LLMModelPricing, LLMProviderId } from '../types/pricing';

export const MAX_COMPARED_MODELS = 3;

export interface ModelPriceComparisonMetric {
  model: LLMModelPricing;
  inputMultiplierVsCheapest: number | null;
  outputMultiplierVsCheapest: number | null;
  inputDeltaPer1M: number;
  outputDeltaPer1M: number;
  isCheapestInput: boolean;
  isCheapestOutput: boolean;
}

export function getModelsByProvider(
  dataset: readonly LLMModelPricing[],
  provider: LLMProviderId
): LLMModelPricing[] {
  return dataset.filter((model) => model.provider === provider);
}

export function findModelById(
  dataset: readonly LLMModelPricing[],
  modelId: string
): LLMModelPricing | undefined {
  return dataset.find((model) => model.modelId === modelId);
}

/**
 * Adds or removes a modelId in the side-by-side comparison list (max 3).
 */
export function toggleComparedModelId(
  currentIds: readonly string[],
  modelId: string,
  maxModels = MAX_COMPARED_MODELS
): string[] {
  if (currentIds.includes(modelId)) {
    return currentIds.filter((id) => id !== modelId);
  }
  if (currentIds.length >= maxModels) {
    return [...currentIds.slice(1), modelId];
  }
  return [...currentIds, modelId];
}

export function addComparedModelId(
  currentIds: readonly string[],
  modelId: string,
  maxModels = MAX_COMPARED_MODELS
): string[] {
  if (currentIds.includes(modelId)) {
    return [...currentIds];
  }
  if (currentIds.length >= maxModels) {
    return [...currentIds.slice(1), modelId];
  }
  return [...currentIds, modelId];
}

/**
 * Computes deterministic input/output $/1M price deltas and multipliers
 * relative to the lowest-priced model in the provided comparison selection.
 */
export function computeModelPriceDifferences(
  selectedModels: readonly LLMModelPricing[]
): ModelPriceComparisonMetric[] {
  if (selectedModels.length === 0) {
    return [];
  }

  const minInput = Math.min(...selectedModels.map((m) => m.inputPricePer1M));
  const minOutput = Math.min(...selectedModels.map((m) => m.outputPricePer1M));

  return selectedModels.map((model) => ({
    model,
    inputMultiplierVsCheapest: minInput > 0 ? model.inputPricePer1M / minInput : null,
    outputMultiplierVsCheapest: minOutput > 0 ? model.outputPricePer1M / minOutput : null,
    inputDeltaPer1M: model.inputPricePer1M - minInput,
    outputDeltaPer1M: model.outputPricePer1M - minOutput,
    isCheapestInput: model.inputPricePer1M === minInput,
    isCheapestOutput: model.outputPricePer1M === minOutput,
  }));
}
