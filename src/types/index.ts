export type {
  AIIntakeResponse,
  AIIntakeService,
  AIIntakeStatus,
  ApplicationType,
  BudgetPreference,
  EditableExtractedWorkload,
  EstimatedLatencyTier,
  ExtractedWorkloadData,
  LatencyRequirement,
  ModelRecommendation,
  QualityRequirement,
  RoutingAnalysisResult,
  WorkloadIntakeInput,
} from './intake';

export type {
  CombinedWorkloadSummary,
  LLMModelPricing,
  LLMProviderId,
  ModelCostComparison,
  MonthlyCostBreakdown,
  MonthlyWorkloadInput,
  QualityTier,
  RequestCostBreakdown,
  TokenUsageInput,
  WorkloadLineCostResult,
  WorkloadLineInput,
  WorkloadValidationErrors,
} from './pricing';

export interface NavItem {
  label: string;
  to: string;
  isAnchor?: boolean;
}

export interface OptimizationStep {
  stepNumber: string;
  title: string;
  description: string;
  highlights: string[];
}

export interface OptimizationPillar {
  id: string;
  title: string;
  description: string;
  tag: string;
}

export interface PreviewLever {
  id: string;
  label: string;
  status: string;
}
