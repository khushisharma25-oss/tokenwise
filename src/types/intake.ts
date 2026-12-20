import type { LLMModelPricing, QualityTier, WorkloadLineCostResult } from './pricing';

export type BudgetPreference = 'cost-effective' | 'balanced' | 'performance-first';

export type ApplicationType =
  | 'customer-support'
  | 'content-generation'
  | 'classification-routing'
  | 'code-assistant'
  | 'rag-qa'
  | 'complex-reasoning'
  | 'general-chat';

export type LatencyRequirement = 'ultra-low' | 'low' | 'standard' | 'batch';

export type QualityRequirement = 'basic' | 'high' | 'frontier';

export type EstimatedLatencyTier = 'ultra-low' | 'low' | 'standard';

export interface ExtractedWorkloadData {
  workloadName: string;
  monthlyRequests: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  preferredQualityTier: QualityTier;
  budgetPreference: BudgetPreference;
  applicationType?: ApplicationType;
  monthlyBudgetUsd?: number | null;
  latencyRequirement?: LatencyRequirement;
  qualityRequirement?: QualityRequirement;
}

export interface EditableExtractedWorkload {
  workloadName: string;
  applicationType: ApplicationType;
  monthlyRequestsRaw: string;
  inputTokensPerRequestRaw: string;
  outputTokensPerRequestRaw: string;
  monthlyBudgetRaw: string;
  latencyRequirement: LatencyRequirement;
  qualityRequirement: QualityRequirement;
  preferredQualityTier: QualityTier;
  budgetPreference: BudgetPreference;
}

export interface WorkloadIntakeInput {
  workloadName: string;
  description: string;
  applicationType: ApplicationType;
  monthlyRequests: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  monthlyBudgetUsd: number | null;
  budgetPreference: BudgetPreference;
  latencyRequirement: LatencyRequirement;
  qualityRequirement: QualityRequirement;
}

export interface ModelRecommendation {
  model: LLMModelPricing;
  rank: number;
  roleLabel: string;
  score: number;
  costScore: number;
  qualityScore: number;
  latencyScore: number;
  estimatedLatencyTier: EstimatedLatencyTier;
  costBreakdown: WorkloadLineCostResult;
  withinBudget: boolean | null;
  budgetDeltaUsd: number | null;
  savingsVsFlagshipUsd: number;
  savingsVsFlagshipPercent: number;
  savingsVsPrimaryUsd: number;
  savingsVsPrimaryPercent: number;
  reasons: string[];
  tradeoffs: string[];
}

export interface RoutingAnalysisResult {
  input: WorkloadIntakeInput;
  mode: 'rule-based' | 'backend-ai';
  flagshipBaselineModel: LLMModelPricing;
  flagshipBaselineMonthlyCost: number;
  recommendations: ModelRecommendation[];
  allEvaluatedCount: number;
  eligibleContextCount: number;
  summaryNote: string;
}

export type AIIntakeStatus =
  'idle' | 'loading' | 'success' | 'rule-based' | 'not-connected' | 'error';

export interface AIIntakeResponse {
  extracted: ExtractedWorkloadData;
  source: 'backend-ai' | 'rule-based';
}

export interface AIIntakeService {
  readonly isConnected: boolean;
  analyzeWorkload: (
    description: string,
    signal?: AbortSignal
  ) => Promise<AIIntakeResponse>;
}
