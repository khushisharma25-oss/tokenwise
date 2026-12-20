import type {
  CombinedWorkloadSummary,
  LLMModelPricing,
  ModelCostComparison,
  MonthlyCostBreakdown,
  MonthlyWorkloadInput,
  RequestCostBreakdown,
  TokenUsageInput,
  WorkloadLineCostResult,
  WorkloadLineInput,
  WorkloadValidationErrors,
} from '../types/pricing';

export const TOKENS_PER_MILLION = 1_000_000;
export const DEFAULT_DAYS_PER_MONTH = 30;
export const MONTHS_PER_YEAR = 12;
export const MAX_WORKLOAD_NUMERIC_INPUT = 1_000_000_000_000;

function assertValidNonNegativeNumber(value: number, fieldName: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${fieldName} must be a finite number.`);
  }
  if (value < 0) {
    throw new RangeError(`${fieldName} cannot be negative.`);
  }
}

function assertValidPositiveNumber(value: number, fieldName: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${fieldName} must be a finite number.`);
  }
  if (value <= 0) {
    throw new RangeError(`${fieldName} must be greater than zero.`);
  }
}

function validateModelRates(model: LLMModelPricing): void {
  assertValidNonNegativeNumber(model.inputPricePer1M, 'inputPricePer1M');
  assertValidNonNegativeNumber(model.outputPricePer1M, 'outputPricePer1M');
}

/**
 * Calculates input token cost in USD given token count and price per 1M tokens.
 */
export function calculateInputCost(inputTokens: number, inputPricePer1M: number): number {
  assertValidNonNegativeNumber(inputTokens, 'inputTokens');
  assertValidNonNegativeNumber(inputPricePer1M, 'inputPricePer1M');

  if (inputTokens === 0 || inputPricePer1M === 0) {
    return 0;
  }

  return (inputTokens / TOKENS_PER_MILLION) * inputPricePer1M;
}

/**
 * Calculates output token cost in USD given token count and price per 1M tokens.
 */
export function calculateOutputCost(
  outputTokens: number,
  outputPricePer1M: number
): number {
  assertValidNonNegativeNumber(outputTokens, 'outputTokens');
  assertValidNonNegativeNumber(outputPricePer1M, 'outputPricePer1M');

  if (outputTokens === 0 || outputPricePer1M === 0) {
    return 0;
  }

  return (outputTokens / TOKENS_PER_MILLION) * outputPricePer1M;
}

/**
 * Calculates input, output, and combined USD cost for a single LLM API request.
 */
export function calculateRequestCost(
  model: LLMModelPricing,
  usage: TokenUsageInput
): RequestCostBreakdown {
  validateModelRates(model);

  const inputCost = calculateInputCost(usage.inputTokens, model.inputPricePer1M);
  const outputCost = calculateOutputCost(usage.outputTokens, model.outputPricePer1M);

  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
  };
}

/**
 * Calculates daily and monthly USD cost breakdowns for a recurring API workload.
 */
export function calculateMonthlyCost(
  model: LLMModelPricing,
  workload: MonthlyWorkloadInput
): MonthlyCostBreakdown {
  const daysPerMonth = workload.daysPerMonth ?? DEFAULT_DAYS_PER_MONTH;

  assertValidNonNegativeNumber(workload.requestsPerDay, 'requestsPerDay');
  assertValidPositiveNumber(daysPerMonth, 'daysPerMonth');

  const perRequest = calculateRequestCost(model, {
    inputTokens: workload.inputTokensPerRequest,
    outputTokens: workload.outputTokensPerRequest,
  });

  const monthlyRequests = workload.requestsPerDay * daysPerMonth;
  const dailyCost = perRequest.totalCost * workload.requestsPerDay;
  const monthlyInputCost = perRequest.inputCost * monthlyRequests;
  const monthlyOutputCost = perRequest.outputCost * monthlyRequests;
  const monthlyTotalCost = monthlyInputCost + monthlyOutputCost;

  return {
    perRequest,
    dailyCost,
    monthlyInputCost,
    monthlyOutputCost,
    monthlyTotalCost,
    monthlyRequests,
    daysPerMonth,
  };
}

/**
 * Compares any list of models for a workload, sorted from lowest to highest monthly cost.
 */
export function compareModelsForWorkload(
  models: readonly LLMModelPricing[],
  workload: MonthlyWorkloadInput
): ModelCostComparison[] {
  return models
    .map((model) => {
      const monthlyCost = calculateMonthlyCost(model, workload);
      return {
        model,
        requestCost: monthlyCost.perRequest,
        monthlyCost,
      };
    })
    .sort((a, b) => a.monthlyCost.monthlyTotalCost - b.monthlyCost.monthlyTotalCost);
}

/**
 * Formats a USD currency amount cleanly for micro-costs and monthly totals.
 */
export function formatUsd(amount: number): string {
  assertValidNonNegativeNumber(amount, 'amount');

  if (amount === 0) return '$0.00';
  if (amount < 0.0001) return `$${amount.toFixed(6)}`;
  if (amount < 0.01) return `$${amount.toFixed(4)}`;

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Formats per-1M token unit rates while preserving sub-cent precision
 * (e.g., $0.075, $0.0375, $0.044, $2.00).
 */
export function formatTokenRateUsd(rate: number): string {
  assertValidNonNegativeNumber(rate, 'rate');

  if (rate === 0) return '$0.00';

  const fixed = rate.toFixed(4).replace(/0+$/, '');
  const [whole, decimals = ''] = fixed.split('.');
  const paddedDecimals = decimals.length >= 2 ? decimals : decimals.padEnd(2, '0');
  return `$${whole}.${paddedDecimals}`;
}

/**
 * Calculates token volumes, monthly input/output/total cost, and annual cost
 * for a single workload line using its selected model.
 */
export function calculateWorkloadLineCost(
  model: LLMModelPricing,
  line: WorkloadLineInput
): WorkloadLineCostResult {
  assertValidNonNegativeNumber(line.monthlyRequests, 'monthlyRequests');

  const perRequest = calculateRequestCost(model, {
    inputTokens: line.avgInputTokens,
    outputTokens: line.avgOutputTokens,
  });

  const monthlyInputTokens = line.monthlyRequests * line.avgInputTokens;
  const monthlyOutputTokens = line.monthlyRequests * line.avgOutputTokens;
  const monthlyTotalTokens = monthlyInputTokens + monthlyOutputTokens;

  const monthlyInputCost = perRequest.inputCost * line.monthlyRequests;
  const monthlyOutputCost = perRequest.outputCost * line.monthlyRequests;
  const monthlyTotalCost = monthlyInputCost + monthlyOutputCost;
  const estimatedAnnualCost = monthlyTotalCost * MONTHS_PER_YEAR;
  const exceedsContextWindow =
    line.avgInputTokens + line.avgOutputTokens > model.contextWindow;

  return {
    line,
    model,
    perRequest,
    monthlyInputTokens,
    monthlyOutputTokens,
    monthlyTotalTokens,
    monthlyInputCost,
    monthlyOutputCost,
    monthlyTotalCost,
    estimatedAnnualCost,
    exceedsContextWindow,
  };
}

/**
 * Aggregates individual workload line calculations into a combined monthly & annual total.
 * Safely returns zeros for empty workload lists.
 */
export function summarizeWorkloadLines(
  results: readonly WorkloadLineCostResult[]
): CombinedWorkloadSummary {
  return results.reduce<CombinedWorkloadSummary>(
    (acc, item) => ({
      lineCount: acc.lineCount + 1,
      totalMonthlyRequests: acc.totalMonthlyRequests + item.line.monthlyRequests,
      totalMonthlyInputTokens: acc.totalMonthlyInputTokens + item.monthlyInputTokens,
      totalMonthlyOutputTokens: acc.totalMonthlyOutputTokens + item.monthlyOutputTokens,
      totalMonthlyTokens: acc.totalMonthlyTokens + item.monthlyTotalTokens,
      totalMonthlyInputCost: acc.totalMonthlyInputCost + item.monthlyInputCost,
      totalMonthlyOutputCost: acc.totalMonthlyOutputCost + item.monthlyOutputCost,
      totalMonthlyCost: acc.totalMonthlyCost + item.monthlyTotalCost,
      estimatedAnnualCost: acc.estimatedAnnualCost + item.estimatedAnnualCost,
    }),
    {
      lineCount: 0,
      totalMonthlyRequests: 0,
      totalMonthlyInputTokens: 0,
      totalMonthlyOutputTokens: 0,
      totalMonthlyTokens: 0,
      totalMonthlyInputCost: 0,
      totalMonthlyOutputCost: 0,
      totalMonthlyCost: 0,
      estimatedAnnualCost: 0,
    }
  );
}

/**
 * Validates raw numeric string inputs for a workload line form.
 */
export function validateWorkloadNumericInputs(
  raw: {
    monthlyRequests: string;
    avgInputTokens: string;
    avgOutputTokens: string;
  },
  contextWindow?: number
): WorkloadValidationErrors {
  const errors: WorkloadValidationErrors = {};

  const parseField = (
    value: string,
    label: string,
    allowFloat = false
  ): number | null => {
    const trimmed = value.trim();
    if (trimmed === '') {
      return Number.NaN;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_WORKLOAD_NUMERIC_INPUT) {
      return null;
    }
    if (!allowFloat && !Number.isInteger(parsed)) {
      return null;
    }
    void label;
    return parsed;
  };

  const reqs = parseField(raw.monthlyRequests, 'Monthly requests');
  if (reqs === null || Number.isNaN(reqs)) {
    errors.monthlyRequests = 'Enter a whole number between 0 and 1,000,000,000,000.';
  }

  const inputTok = parseField(raw.avgInputTokens, 'Average input tokens');
  if (inputTok === null || Number.isNaN(inputTok)) {
    errors.avgInputTokens = 'Enter a whole number between 0 and 1,000,000,000,000.';
  }

  const outputTok = parseField(raw.avgOutputTokens, 'Average output tokens');
  if (outputTok === null || Number.isNaN(outputTok)) {
    errors.avgOutputTokens = 'Enter a whole number between 0 and 1,000,000,000,000.';
  }

  if (
    contextWindow !== undefined &&
    inputTok !== null &&
    !Number.isNaN(inputTok) &&
    outputTok !== null &&
    !Number.isNaN(outputTok) &&
    inputTok + outputTok > contextWindow
  ) {
    errors.contextWarning = `Combined tokens (${(inputTok + outputTok).toLocaleString()}) exceed this model's ${contextWindow.toLocaleString()}-token context window.`;
  }

  return errors;
}

/**
 * Formats integer counts and large token volumes cleanly.
 */
export function formatInteger(value: number): string {
  assertValidNonNegativeNumber(value, 'value');
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

export function formatContextWindow(tokens: number): string {
  assertValidPositiveNumber(tokens, 'tokens');
  if (tokens >= 1_000_000) {
    const millions = tokens / 1_000_000;
    return Number.isInteger(millions) ? `${millions}M` : `${millions.toFixed(2)}M`;
  }
  return `${Math.round(tokens / 1_000)}K`;
}
