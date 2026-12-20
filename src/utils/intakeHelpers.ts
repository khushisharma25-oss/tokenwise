import type {
  ApplicationType,
  BudgetPreference,
  EditableExtractedWorkload,
  ExtractedWorkloadData,
  LatencyRequirement,
  QualityRequirement,
  WorkloadIntakeInput,
} from '../types/intake';
import type { LLMModelPricing, QualityTier } from '../types/pricing';
import {
  MAX_WORKLOAD_NUMERIC_INPUT,
  validateWorkloadNumericInputs,
} from './costCalculator';
import { APPLICATION_TYPE_LABELS } from './routingEngine';

export const EXAMPLE_WORKLOAD_DESCRIPTION =
  'We run a customer support assistant handling 150,000 requests per month. Each request uses around 1,800 input tokens and generates 450 output tokens. Our monthly budget is $150, and we need low latency with high production quality.';

export const INTAKE_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
}> = [
  {
    id: 'support',
    label: 'Customer Support',
    description: EXAMPLE_WORKLOAD_DESCRIPTION,
  },
  {
    id: 'content',
    label: 'Content Generation',
    description:
      'Content generation pipeline producing 40,000 blog & marketing drafts per month with 1,200 input tokens and 900 output tokens. Standard latency is fine, budget is $120/month, high quality needed.',
  },
  {
    id: 'coding',
    label: 'Code Assistant',
    description:
      'Internal code generation and PR review assistant handling 25,000 requests/month with 4,000 input tokens and 1,200 output tokens. Needs frontier quality and low latency, performance-first.',
  },
];

export const MIN_INTAKE_DESCRIPTION_LENGTH = 10;
export const MAX_INTAKE_DESCRIPTION_LENGTH = 2000;

export interface ExtractedWorkloadValidationErrors {
  workloadName?: string;
  monthlyRequests?: string;
  inputTokensPerRequest?: string;
  outputTokensPerRequest?: string;
  monthlyBudget?: string;
}

export function qualityRequirementToTier(quality: QualityRequirement): QualityTier {
  if (quality === 'basic') return 'smallest';
  if (quality === 'frontier') return 'flagship';
  return 'mid-tier';
}

export function tierToQualityRequirement(tier: QualityTier): QualityRequirement {
  if (tier === 'smallest') return 'basic';
  if (tier === 'flagship') return 'frontier';
  return 'high';
}

export function createEmptyEditableWorkload(): EditableExtractedWorkload {
  return {
    workloadName: 'Customer Support Assistant',
    applicationType: 'customer-support',
    monthlyRequestsRaw: '150000',
    inputTokensPerRequestRaw: '1800',
    outputTokensPerRequestRaw: '450',
    monthlyBudgetRaw: '150',
    latencyRequirement: 'low',
    qualityRequirement: 'high',
    preferredQualityTier: 'mid-tier',
    budgetPreference: 'balanced',
  };
}

export function toEditableExtractedWorkload(
  data: ExtractedWorkloadData
): EditableExtractedWorkload {
  const qualityRequirement =
    data.qualityRequirement ?? tierToQualityRequirement(data.preferredQualityTier);
  return {
    workloadName: data.workloadName,
    applicationType: data.applicationType ?? 'general-chat',
    monthlyRequestsRaw: String(data.monthlyRequests),
    inputTokensPerRequestRaw: String(data.inputTokensPerRequest),
    outputTokensPerRequestRaw: String(data.outputTokensPerRequest),
    monthlyBudgetRaw:
      data.monthlyBudgetUsd !== undefined && data.monthlyBudgetUsd !== null
        ? String(data.monthlyBudgetUsd)
        : '',
    latencyRequirement: data.latencyRequirement ?? 'low',
    qualityRequirement,
    preferredQualityTier: data.preferredQualityTier,
    budgetPreference: data.budgetPreference,
  };
}

function parseScaledInteger(rawNumber: string, suffix?: string): number | null {
  const cleaned = rawNumber.replace(/,/g, '');
  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  const multiplier =
    suffix?.toLowerCase() === 'm' ? 1_000_000 : suffix?.toLowerCase() === 'k' ? 1_000 : 1;
  const result = Math.round(numeric * multiplier);
  return result <= MAX_WORKLOAD_NUMERIC_INPUT ? result : null;
}

/**
 * Transparent rule-based parser for plain-English workload descriptions.
 * Extracts numeric traffic/token/budget hints and requirement keywords locally without an LLM.
 */
export function parseDescriptionToExtractedWorkload(
  description: string
): ExtractedWorkloadData {
  const lower = description.toLowerCase();

  let applicationType: ApplicationType = 'general-chat';
  if (/\b(support|helpdesk|ticket|customer)\b/.test(lower)) {
    applicationType = 'customer-support';
  } else if (/\b(content|blog|copywriting|marketing|article|draft)\b/.test(lower)) {
    applicationType = 'content-generation';
  } else if (/\b(classif|triage|routing|tag|extract|moderation)\b/.test(lower)) {
    applicationType = 'classification-routing';
  } else if (/\b(code|coding|program|sql|debug|pr review|developer)\b/.test(lower)) {
    applicationType = 'code-assistant';
  } else if (/\b(rag|retrieval|document|knowledge base|q&a|qa)\b/.test(lower)) {
    applicationType = 'rag-qa';
  } else if (/\b(reason|research|legal|finance|math|complex analysis)\b/.test(lower)) {
    applicationType = 'complex-reasoning';
  }

  let latencyRequirement: LatencyRequirement = 'low';
  if (
    /\b(ultra[- ]?low|real[- ]?time|realtime|instant|voice|<\s*500\s*ms)\b/.test(lower)
  ) {
    latencyRequirement = 'ultra-low';
  } else if (/\b(batch|async|asynchronous|offline|overnight|scheduled)\b/.test(lower)) {
    latencyRequirement = 'batch';
  } else if (/\b(standard latency|normal latency|no strict latency)\b/.test(lower)) {
    latencyRequirement = 'standard';
  } else if (/\b(low latency|fast|interactive|chat)\b/.test(lower)) {
    latencyRequirement = 'low';
  }

  let qualityRequirement: QualityRequirement = 'high';
  if (
    /\b(frontier|maximum quality|best quality|flagship|highest accuracy)\b/.test(lower)
  ) {
    qualityRequirement = 'frontier';
  } else if (/\b(basic|simple|lightweight|routine)\b/.test(lower)) {
    qualityRequirement = 'basic';
  } else if (/\b(high|production|accurate|reliable)\b/.test(lower)) {
    qualityRequirement = 'high';
  }

  let budgetPreference: BudgetPreference = 'balanced';
  if (
    /\b(cost[- ]?effective|cheap|cheapest|save|low cost|minimal cost|budget[- ]?friendly)\b/.test(
      lower
    )
  ) {
    budgetPreference = 'cost-effective';
  } else if (
    /\b(performance[- ]?first|best possible|accuracy first|quality first)\b/.test(lower)
  ) {
    budgetPreference = 'performance-first';
  }

  const reqMatch = description.match(
    /(\d[\d,]*(?:\.\d+)?)\s*([km])?\s*(?:monthly\s+)?(?:requests?|reqs?|calls?|queries|drafts|messages)/i
  );
  const monthlyRequests =
    (reqMatch ? parseScaledInteger(reqMatch[1], reqMatch[2]) : null) ?? 100_000;

  const inMatch =
    description.match(/(\d[\d,]*(?:\.\d+)?)\s*([km])?\s*(?:avg\s*)?input\s*tokens?/i) ??
    description.match(/input\s*(?:tokens?)?\s*[:=]?\s*(\d[\d,]*(?:\.\d+)?)\s*([km])?/i);
  const inputTokensPerRequest =
    (inMatch ? parseScaledInteger(inMatch[1], inMatch[2]) : null) ?? 1_500;

  const outMatch =
    description.match(
      /(\d[\d,]*(?:\.\d+)?)\s*([km])?\s*(?:avg\s*)?(?:output|completion|response)\s*tokens?/i
    ) ??
    description.match(
      /(?:output|completion)\s*(?:tokens?)?\s*[:=]?\s*(\d[\d,]*(?:\.\d+)?)\s*([km])?/i
    );
  const outputTokensPerRequest =
    (outMatch ? parseScaledInteger(outMatch[1], outMatch[2]) : null) ?? 400;

  const budgetMatch =
    description.match(/budget[^$\d]{0,18}\$?\s*(\d[\d,]*(?:\.\d+)?)/i) ??
    description.match(/\$\s*(\d[\d,]*(?:\.\d+)?)\s*(?:\/?\s*mo(?:nth)?|monthly|budget)/i);
  const monthlyBudgetUsd = budgetMatch ? Number(budgetMatch[1].replace(/,/g, '')) : null;

  return {
    workloadName: APPLICATION_TYPE_LABELS[applicationType],
    applicationType,
    monthlyRequests,
    inputTokensPerRequest,
    outputTokensPerRequest,
    monthlyBudgetUsd:
      monthlyBudgetUsd !== null &&
      Number.isFinite(monthlyBudgetUsd) &&
      monthlyBudgetUsd >= 0
        ? monthlyBudgetUsd
        : null,
    latencyRequirement,
    qualityRequirement,
    preferredQualityTier: qualityRequirementToTier(qualityRequirement),
    budgetPreference,
  };
}

export function validateIntakeDescription(description: string): string | null {
  const trimmed = description.trim();
  if (trimmed.length === 0) {
    return 'Describe your AI application and requirements before extracting.';
  }
  if (trimmed.length < MIN_INTAKE_DESCRIPTION_LENGTH) {
    return `Please provide at least ${MIN_INTAKE_DESCRIPTION_LENGTH} characters of workload context.`;
  }
  if (trimmed.length > MAX_INTAKE_DESCRIPTION_LENGTH) {
    return `Description must be ${MAX_INTAKE_DESCRIPTION_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateEditableExtractedWorkload(
  fields: EditableExtractedWorkload
): ExtractedWorkloadValidationErrors {
  const errors: ExtractedWorkloadValidationErrors = {};

  if (fields.workloadName.trim().length === 0) {
    errors.workloadName = 'Enter a workload name.';
  }

  const numericErrors = validateWorkloadNumericInputs({
    monthlyRequests: fields.monthlyRequestsRaw,
    avgInputTokens: fields.inputTokensPerRequestRaw,
    avgOutputTokens: fields.outputTokensPerRequestRaw,
  });

  if (numericErrors.monthlyRequests) {
    errors.monthlyRequests = numericErrors.monthlyRequests;
  }
  if (numericErrors.avgInputTokens) {
    errors.inputTokensPerRequest = numericErrors.avgInputTokens;
  }
  if (numericErrors.avgOutputTokens) {
    errors.outputTokensPerRequest = numericErrors.avgOutputTokens;
  }

  const trimmedBudget = fields.monthlyBudgetRaw.trim();
  if (trimmedBudget.length > 0) {
    const parsedBudget = Number(trimmedBudget);
    if (
      !Number.isFinite(parsedBudget) ||
      parsedBudget < 0 ||
      parsedBudget > MAX_WORKLOAD_NUMERIC_INPUT
    ) {
      errors.monthlyBudget = 'Enter a budget of $0 or greater, or leave blank.';
    }
  }

  return errors;
}

export function parseEditableExtractedWorkload(
  fields: EditableExtractedWorkload,
  description = ''
): WorkloadIntakeInput | null {
  const errors = validateEditableExtractedWorkload(fields);
  if (Object.keys(errors).length > 0) {
    return null;
  }

  const trimmedBudget = fields.monthlyBudgetRaw.trim();
  const monthlyBudgetUsd = trimmedBudget.length > 0 ? Number(trimmedBudget) : null;

  return {
    workloadName: fields.workloadName.trim(),
    description: description.trim(),
    applicationType: fields.applicationType,
    monthlyRequests: Number(fields.monthlyRequestsRaw.trim()),
    inputTokensPerRequest: Number(fields.inputTokensPerRequestRaw.trim()),
    outputTokensPerRequest: Number(fields.outputTokensPerRequestRaw.trim()),
    monthlyBudgetUsd,
    budgetPreference: fields.budgetPreference,
    latencyRequirement: fields.latencyRequirement,
    qualityRequirement: fields.qualityRequirement,
  };
}

/**
 * Deterministically picks a matching model from the verified pricing dataset
 * based on the user's selected quality tier and budget preference.
 */
export function selectModelForWorkloadPreferences(
  dataset: readonly LLMModelPricing[],
  preferredQualityTier: QualityTier,
  budgetPreference: BudgetPreference
): LLMModelPricing {
  const tierMatches = dataset.filter(
    (model) => model.qualityTier === preferredQualityTier
  );
  const candidates = tierMatches.length > 0 ? [...tierMatches] : [...dataset];

  candidates.sort((a, b) => {
    const scoreA = a.inputPricePer1M + a.outputPricePer1M;
    const scoreB = b.inputPricePer1M + b.outputPricePer1M;
    return budgetPreference === 'performance-first' ? scoreB - scoreA : scoreA - scoreB;
  });

  return candidates[0];
}
