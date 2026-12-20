import { LLM_PRICING_DATASET, PROVIDER_METADATA } from '../data/llmPricing';
import type { LLMModelPricing, LLMProviderId, WorkloadLineInput } from '../types/pricing';
import { findModelById, getModelsByProvider } from './comparatorHelpers';
import {
  calculateWorkloadLineCost,
  summarizeWorkloadLines,
  validateWorkloadNumericInputs,
} from './costCalculator';
import type {
  CombinedWorkloadSummary,
  WorkloadLineCostResult,
  WorkloadValidationErrors,
} from '../types/pricing';

export interface EditableWorkloadLine {
  id: string;
  name: string;
  provider: LLMProviderId;
  modelId: string;
  monthlyRequestsRaw: string;
  avgInputTokensRaw: string;
  avgOutputTokensRaw: string;
}

export interface EvaluatedWorkloadLine {
  editable: EditableWorkloadLine;
  model: LLMModelPricing;
  errors: WorkloadValidationErrors;
  hasBlockingErrors: boolean;
  result: WorkloadLineCostResult | null;
}

function generateWorkloadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `wl-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `wl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getUniqueWorkloadName(
  existingLines: readonly EditableWorkloadLine[],
  baseName: string
): string {
  const cleanBase = baseName.trim() || 'API Workload';
  const existingNames = new Set(
    existingLines.map((line) => line.name.trim().toLowerCase()).filter(Boolean)
  );

  if (!existingNames.has(cleanBase.toLowerCase())) {
    return cleanBase;
  }

  let suffix = 2;
  while (existingNames.has(`${cleanBase} (${suffix})`.toLowerCase())) {
    suffix += 1;
  }
  return `${cleanBase} (${suffix})`;
}

export function getNextNumberedWorkloadName(
  existingLines: readonly EditableWorkloadLine[],
  prefix = 'Workload'
): string {
  const existingNames = new Set(
    existingLines.map((line) => line.name.trim().toLowerCase()).filter(Boolean)
  );

  let index = 1;
  while (existingNames.has(`${prefix} #${index}`.toLowerCase())) {
    index += 1;
  }
  return `${prefix} #${index}`;
}

export function createEditableWorkloadLine(
  overrides: Partial<EditableWorkloadLine> = {}
): EditableWorkloadLine {
  const provider: LLMProviderId = overrides.provider ?? 'openai';
  const providerModels = getModelsByProvider(LLM_PRICING_DATASET, provider);
  const defaultModelId = providerModels[0]?.modelId ?? LLM_PRICING_DATASET[0].modelId;

  return {
    id: overrides.id ?? generateWorkloadId(),
    name: overrides.name ?? 'API Workload',
    provider,
    modelId: overrides.modelId ?? defaultModelId,
    monthlyRequestsRaw: overrides.monthlyRequestsRaw ?? '100000',
    avgInputTokensRaw: overrides.avgInputTokensRaw ?? '1500',
    avgOutputTokensRaw: overrides.avgOutputTokensRaw ?? '400',
  };
}

export function getDefaultWorkloadLines(): EditableWorkloadLine[] {
  return [
    createEditableWorkloadLine({
      id: 'wl-default-1',
      name: 'Primary Assistant Endpoint',
      provider: 'anthropic',
      modelId: 'claude-sonnet-5-5',
      monthlyRequestsRaw: '100000',
      avgInputTokensRaw: '1800',
      avgOutputTokensRaw: '450',
    }),
    createEditableWorkloadLine({
      id: 'wl-default-2',
      name: 'Classification & Routing Worker',
      provider: 'openai',
      modelId: 'gpt-6-luna',
      monthlyRequestsRaw: '500000',
      avgInputTokensRaw: '600',
      avgOutputTokensRaw: '120',
    }),
  ];
}

export function isValidStoredWorkloadLines(
  value: unknown
): value is EditableWorkloadLine[] {
  if (!Array.isArray(value)) return false;

  return value.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const record = item as Record<string, unknown>;
    return (
      typeof record.id === 'string' &&
      typeof record.name === 'string' &&
      typeof record.provider === 'string' &&
      record.provider in PROVIDER_METADATA &&
      typeof record.modelId === 'string' &&
      typeof record.monthlyRequestsRaw === 'string' &&
      typeof record.avgInputTokensRaw === 'string' &&
      typeof record.avgOutputTokensRaw === 'string'
    );
  });
}

export function evaluateWorkloadLine(
  editable: EditableWorkloadLine,
  dataset: readonly LLMModelPricing[] = LLM_PRICING_DATASET
): EvaluatedWorkloadLine {
  const matchedById = findModelById(dataset, editable.modelId);
  const model =
    (matchedById && matchedById.provider === editable.provider
      ? matchedById
      : undefined) ??
    getModelsByProvider(dataset, editable.provider)[0] ??
    matchedById ??
    dataset[0];

  const errors = validateWorkloadNumericInputs(
    {
      monthlyRequests: editable.monthlyRequestsRaw,
      avgInputTokens: editable.avgInputTokensRaw,
      avgOutputTokens: editable.avgOutputTokensRaw,
    },
    model.contextWindow
  );

  const hasBlockingErrors = Boolean(
    errors.monthlyRequests || errors.avgInputTokens || errors.avgOutputTokens
  );

  if (hasBlockingErrors) {
    return {
      editable,
      model,
      errors,
      hasBlockingErrors: true,
      result: null,
    };
  }

  const parsedInput: WorkloadLineInput = {
    id: editable.id,
    name: editable.name,
    provider: model.provider,
    modelId: model.modelId,
    monthlyRequests: Number(editable.monthlyRequestsRaw.trim()),
    avgInputTokens: Number(editable.avgInputTokensRaw.trim()),
    avgOutputTokens: Number(editable.avgOutputTokensRaw.trim()),
  };

  return {
    editable,
    model,
    errors,
    hasBlockingErrors: false,
    result: calculateWorkloadLineCost(model, parsedInput),
  };
}

export function evaluateAllWorkloadLines(
  lines: readonly EditableWorkloadLine[],
  dataset: readonly LLMModelPricing[] = LLM_PRICING_DATASET
): {
  evaluated: EvaluatedWorkloadLine[];
  summary: CombinedWorkloadSummary;
  invalidLineCount: number;
} {
  const evaluated = lines.map((line) => evaluateWorkloadLine(line, dataset));
  const validResults = evaluated
    .map((item) => item.result)
    .filter((res): res is WorkloadLineCostResult => res !== null);

  return {
    evaluated,
    summary: summarizeWorkloadLines(validResults),
    invalidLineCount: evaluated.filter((item) => item.hasBlockingErrors).length,
  };
}
