export type LLMProviderId =
  'openai' | 'anthropic' | 'google' | 'mistral' | 'deepseek' | 'groq';

export type QualityTier = 'flagship' | 'mid-tier' | 'smallest';

export interface LLMModelPricing {
  provider: LLMProviderId;
  providerDisplayName: string;
  /** Exact API identifier used when invoking the provider's API */
  modelId: string;
  displayName: string;
  /** Standard input token price in USD per 1,000,000 tokens */
  inputPricePer1M: number;
  /** Standard output token price in USD per 1,000,000 tokens */
  outputPricePer1M: number;
  /** Cached input read price in USD per 1M tokens, or null if not offered/unverified */
  cachedInputPricePer1M: number | null;
  /** Maximum context window size in tokens */
  contextWindow: number;
  /** Provisional tier classification pending formal benchmark evaluation */
  qualityTier: QualityTier;
  /** Explicit flag indicating qualityTier is provisional until benchmark research */
  qualityTierProvisional: true;
  /** Official provider pricing or documentation URL */
  pricingSourceUrl: string;
  /** ISO 8601 verification date (YYYY-MM-DD) */
  dateVerified: string;
  /** Verification caveats, conditional pricing tiers, or context-threshold notes */
  notes?: string;
}

export interface TokenUsageInput {
  inputTokens: number;
  outputTokens: number;
}

export interface MonthlyWorkloadInput {
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  requestsPerDay: number;
  daysPerMonth?: number;
}

export interface RequestCostBreakdown {
  inputCost: number;
  outputCost: number;
  totalCost: number;
}

export interface MonthlyCostBreakdown {
  perRequest: RequestCostBreakdown;
  dailyCost: number;
  monthlyInputCost: number;
  monthlyOutputCost: number;
  monthlyTotalCost: number;
  monthlyRequests: number;
  daysPerMonth: number;
}

export interface ModelCostComparison {
  model: LLMModelPricing;
  requestCost: RequestCostBreakdown;
  monthlyCost: MonthlyCostBreakdown;
}

export interface WorkloadLineInput {
  id: string;
  name: string;
  provider: LLMProviderId;
  modelId: string;
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
}

export interface WorkloadLineCostResult {
  line: WorkloadLineInput;
  model: LLMModelPricing;
  perRequest: RequestCostBreakdown;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyTotalTokens: number;
  monthlyInputCost: number;
  monthlyOutputCost: number;
  monthlyTotalCost: number;
  estimatedAnnualCost: number;
  exceedsContextWindow: boolean;
}

export interface CombinedWorkloadSummary {
  lineCount: number;
  totalMonthlyRequests: number;
  totalMonthlyInputTokens: number;
  totalMonthlyOutputTokens: number;
  totalMonthlyTokens: number;
  totalMonthlyInputCost: number;
  totalMonthlyOutputCost: number;
  totalMonthlyCost: number;
  estimatedAnnualCost: number;
}

export interface WorkloadValidationErrors {
  monthlyRequests?: string;
  avgInputTokens?: string;
  avgOutputTokens?: string;
  contextWarning?: string;
}
