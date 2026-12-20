import { LLM_PRICING_DATASET } from '../data/llmPricing';
import type {
  ApplicationType,
  BudgetPreference,
  EstimatedLatencyTier,
  LatencyRequirement,
  ModelRecommendation,
  QualityRequirement,
  RoutingAnalysisResult,
  WorkloadIntakeInput,
} from '../types/intake';
import type { LLMModelPricing, QualityTier } from '../types/pricing';
import {
  calculateWorkloadLineCost,
  formatContextWindow,
  formatUsd,
} from './costCalculator';

export const APPLICATION_TYPE_LABELS: Record<ApplicationType, string> = {
  'customer-support': 'Customer Support & Triage',
  'content-generation': 'Content Generation & Copywriting',
  'classification-routing': 'Classification, Tagging & Extraction',
  'code-assistant': 'Code Generation & Review',
  'rag-qa': 'RAG & Document Q&A',
  'complex-reasoning': 'Complex Reasoning & Analysis',
  'general-chat': 'General Conversational AI',
};

export const LATENCY_REQUIREMENT_LABELS: Record<LatencyRequirement, string> = {
  'ultra-low': 'Ultra-low (<500ms real-time)',
  low: 'Low (Interactive chat / UI)',
  standard: 'Standard (Multi-step / normal)',
  batch: 'Flexible (Async / batch jobs)',
};

export const QUALITY_REQUIREMENT_LABELS: Record<QualityRequirement, string> = {
  basic: 'Basic / Routine Tasks',
  high: 'High / Production Reliability',
  frontier: 'Frontier / Deep Reasoning',
};

export const ESTIMATED_LATENCY_LABELS: Record<EstimatedLatencyTier, string> = {
  'ultra-low': 'Ultra-low (Heuristic)',
  low: 'Low (Heuristic)',
  standard: 'Standard (Heuristic)',
};

/**
 * Rule-based latency tier heuristic (NOT live telemetry).
 * Derived from model class and serving architecture metadata.
 */
const MODEL_LATENCY_HEURISTIC: Record<string, EstimatedLatencyTier> = {
  'openai/gpt-oss-20b': 'ultra-low',
  'openai/gpt-oss-120b': 'ultra-low',
  'qwen/qwen3.8-27b': 'ultra-low',
  'gpt-6-luna': 'low',
  'claude-haiku-5-5': 'low',
  'gemini-3.8-flash': 'low',
  'gemini-3.1-flash-lite': 'low',
  'mistral-small-4-0-26-03': 'low',
  'ministral-3-3b-2512': 'low',
  'deepseek-flash': 'low',
  'gpt-6.2-sol': 'standard',
  'gpt-6.3-astra': 'standard',
  'claude-sonnet-5-5': 'standard',
  'claude-fable-5-2': 'standard',
  'gemini-4-carbon': 'standard',
  'mistral-large-4': 'standard',
  'deepseek-v4-pro': 'standard',
};

export function getEstimatedLatencyTier(model: LLMModelPricing): EstimatedLatencyTier {
  const mapped = MODEL_LATENCY_HEURISTIC[model.modelId];
  if (mapped) return mapped;
  if (model.provider === 'groq') return 'ultra-low';
  if (model.qualityTier === 'smallest') return 'low';
  return 'standard';
}

const QUALITY_TIER_RANK: Record<QualityTier, number> = {
  smallest: 1,
  'mid-tier': 2,
  flagship: 3,
};

const APPLICATION_IDEAL_TIERS: Record<ApplicationType, QualityTier[]> = {
  'classification-routing': ['smallest', 'mid-tier'],
  'customer-support': ['smallest', 'mid-tier'],
  'content-generation': ['mid-tier', 'smallest', 'flagship'],
  'rag-qa': ['mid-tier', 'flagship', 'smallest'],
  'general-chat': ['mid-tier', 'smallest'],
  'code-assistant': ['mid-tier', 'flagship'],
  'complex-reasoning': ['flagship', 'mid-tier'],
};

function computeQualityFitScore(
  model: LLMModelPricing,
  qualityRequirement: QualityRequirement,
  applicationType: ApplicationType
): number {
  const tier = model.qualityTier;
  let base = 60;

  if (qualityRequirement === 'basic') {
    base = tier === 'smallest' ? 96 : tier === 'mid-tier' ? 84 : 65;
  } else if (qualityRequirement === 'high') {
    base = tier === 'mid-tier' ? 96 : tier === 'flagship' ? 86 : 64;
  } else {
    // frontier
    base = tier === 'flagship' ? 98 : tier === 'mid-tier' ? 74 : 40;
  }

  const preferredForApp = APPLICATION_IDEAL_TIERS[applicationType];
  const appBonus =
    preferredForApp[0] === tier ? 4 : preferredForApp.includes(tier) ? 0 : -6;

  return Math.max(0, Math.min(100, base + appBonus));
}

function computeLatencyFitScore(
  estimated: EstimatedLatencyTier,
  requirement: LatencyRequirement
): number {
  if (requirement === 'batch') {
    return 95;
  }
  if (requirement === 'standard') {
    return estimated === 'ultra-low' ? 96 : estimated === 'low' ? 94 : 88;
  }
  if (requirement === 'low') {
    return estimated === 'ultra-low' ? 98 : estimated === 'low' ? 94 : 66;
  }
  // ultra-low
  return estimated === 'ultra-low' ? 100 : estimated === 'low' ? 76 : 42;
}

function computeCostFitScore(
  monthlyCost: number,
  minCost: number,
  maxCost: number,
  monthlyBudgetUsd: number | null,
  budgetPreference: BudgetPreference
): number {
  // Normalized inverse cost position (0..100)
  const costSpan = maxCost - minCost;
  const relativeCostScore =
    costSpan > 0 ? 100 - ((monthlyCost - minCost) / costSpan) * 75 : 100;

  if (monthlyBudgetUsd === null) {
    if (budgetPreference === 'performance-first') {
      return Math.round(relativeCostScore * 0.5 + 50);
    }
    return Math.round(relativeCostScore);
  }

  if (monthlyBudgetUsd === 0) {
    return monthlyCost === 0 ? 100 : 10;
  }

  if (monthlyCost <= monthlyBudgetUsd) {
    const headroom = (monthlyBudgetUsd - monthlyCost) / monthlyBudgetUsd;
    return Math.min(100, Math.round(80 + headroom * 20));
  }

  // Over budget penalty proportional to overrun
  const overrunRatio = (monthlyCost - monthlyBudgetUsd) / monthlyBudgetUsd;
  return Math.max(5, Math.round(62 - Math.min(overrunRatio, 2) * 28));
}

function getScoreWeights(
  budgetPreference: BudgetPreference,
  qualityRequirement: QualityRequirement,
  latencyRequirement: LatencyRequirement
): { cost: number; quality: number; latency: number } {
  let cost = 0.4;
  let quality = 0.35;
  let latency = 0.25;

  if (budgetPreference === 'cost-effective') {
    cost = 0.52;
    quality = 0.26;
    latency = 0.22;
  } else if (budgetPreference === 'performance-first') {
    cost = 0.2;
    quality = 0.58;
    latency = 0.22;
  }

  if (qualityRequirement === 'frontier' && budgetPreference !== 'cost-effective') {
    quality += 0.1;
    cost -= 0.06;
    latency -= 0.04;
  }

  if (latencyRequirement === 'ultra-low') {
    latency += 0.14;
    cost -= 0.07;
    quality -= 0.07;
  } else if (latencyRequirement === 'batch') {
    cost += 0.08;
    latency -= 0.08;
  }

  return { cost, quality, latency };
}

interface ScoredCandidate {
  model: LLMModelPricing;
  score: number;
  costScore: number;
  qualityScore: number;
  latencyScore: number;
  estimatedLatencyTier: EstimatedLatencyTier;
  costBreakdown: ReturnType<typeof calculateWorkloadLineCost>;
  withinBudget: boolean | null;
  budgetDeltaUsd: number | null;
}

function buildRecommendationExplanation(
  candidate: ScoredCandidate,
  input: WorkloadIntakeInput,
  roleLabel: string,
  savingsVsFlagshipUsd: number,
  savingsVsFlagshipPercent: number
): { reasons: string[]; tradeoffs: string[] } {
  const { model, costBreakdown, estimatedLatencyTier, withinBudget, budgetDeltaUsd } =
    candidate;
  const reasons: string[] = [];
  const tradeoffs: string[] = [];

  // Cost & budget reason
  if (withinBudget === true && input.monthlyBudgetUsd !== null) {
    const remaining = Math.abs(budgetDeltaUsd ?? 0);
    reasons.push(
      `Estimated at ${formatUsd(costBreakdown.monthlyTotalCost)}/mo, staying ${formatUsd(remaining)} under your ${formatUsd(input.monthlyBudgetUsd)}/mo budget.`
    );
  } else if (withinBudget === false && input.monthlyBudgetUsd !== null) {
    tradeoffs.push(
      `Exceeds your ${formatUsd(input.monthlyBudgetUsd)}/mo budget by ${formatUsd(budgetDeltaUsd ?? 0)}/mo.`
    );
  } else {
    reasons.push(
      `Estimated monthly cost is ${formatUsd(costBreakdown.monthlyTotalCost)} (${formatUsd(costBreakdown.monthlyInputCost)} input + ${formatUsd(costBreakdown.monthlyOutputCost)} output).`
    );
  }

  if (savingsVsFlagshipUsd > 0.01) {
    reasons.push(
      `Saves ${formatUsd(savingsVsFlagshipUsd)}/mo (${Math.round(savingsVsFlagshipPercent)}%) compared to the flagship baseline for this traffic volume.`
    );
  }

  // Quality & application fit
  const appLabel = APPLICATION_TYPE_LABELS[input.applicationType];
  if (model.qualityTier === 'flagship') {
    reasons.push(
      `Flagship tier (provisional) suited for high-accuracy ${appLabel.toLowerCase()} workflows.`
    );
  } else if (model.qualityTier === 'mid-tier') {
    reasons.push(
      `Mid-tier (provisional) balances reasoning accuracy and unit price for ${appLabel.toLowerCase()}.`
    );
  } else {
    reasons.push(
      `Smallest tier (provisional) minimizes per-token spend for high-volume ${appLabel.toLowerCase()}.`
    );
  }

  // Latency reason
  if (input.latencyRequirement === 'ultra-low' || input.latencyRequirement === 'low') {
    if (estimatedLatencyTier === 'ultra-low' || estimatedLatencyTier === 'low') {
      reasons.push(
        `${ESTIMATED_LATENCY_LABELS[estimatedLatencyTier]} aligns with your ${LATENCY_REQUIREMENT_LABELS[input.latencyRequirement].toLowerCase()} target.`
      );
    } else {
      tradeoffs.push(
        `Standard latency tier (heuristic) may be slower than an ultra-low-latency hosted alternative.`
      );
    }
  } else {
    reasons.push(
      `Supports ${formatContextWindow(model.contextWindow)} context window for ${input.inputTokensPerRequest.toLocaleString()} input + ${input.outputTokensPerRequest.toLocaleString()} output tokens/req.`
    );
  }

  // Context or note caveats
  if (costBreakdown.exceedsContextWindow) {
    tradeoffs.push(
      `Combined tokens (${(input.inputTokensPerRequest + input.outputTokensPerRequest).toLocaleString()}) exceed this model's ${model.contextWindow.toLocaleString()}-token context window.`
    );
  }
  if (model.notes) {
    tradeoffs.push(model.notes);
  }

  void roleLabel;
  return { reasons, tradeoffs };
}

/**
 * Deterministic rule-based workload analyzer and model router.
 * Reuses LLM_PRICING_DATASET and calculateWorkloadLineCost without fabricating API intelligence.
 */
export function analyzeAndRecommendModels(
  input: WorkloadIntakeInput,
  dataset: readonly LLMModelPricing[] = LLM_PRICING_DATASET,
  mode: 'rule-based' | 'backend-ai' = 'rule-based'
): RoutingAnalysisResult {
  const evaluated = dataset.map((model) => {
    const costBreakdown = calculateWorkloadLineCost(model, {
      id: 'intake-preview',
      name: input.workloadName,
      provider: model.provider,
      modelId: model.modelId,
      monthlyRequests: input.monthlyRequests,
      avgInputTokens: input.inputTokensPerRequest,
      avgOutputTokens: input.outputTokensPerRequest,
    });
    return { model, costBreakdown };
  });

  const eligibleContext = evaluated.filter(
    (item) => !item.costBreakdown.exceedsContextWindow
  );
  const pool = eligibleContext.length > 0 ? eligibleContext : evaluated;

  const costs = pool.map((item) => item.costBreakdown.monthlyTotalCost);
  const minCost = Math.min(...costs);
  const maxCost = Math.max(...costs);
  const weights = getScoreWeights(
    input.budgetPreference,
    input.qualityRequirement,
    input.latencyRequirement
  );

  const scoredPool: ScoredCandidate[] = pool.map(({ model, costBreakdown }) => {
    const estimatedLatencyTier = getEstimatedLatencyTier(model);
    const costScore = computeCostFitScore(
      costBreakdown.monthlyTotalCost,
      minCost,
      maxCost,
      input.monthlyBudgetUsd,
      input.budgetPreference
    );
    const qualityScore = computeQualityFitScore(
      model,
      input.qualityRequirement,
      input.applicationType
    );
    const latencyScore = computeLatencyFitScore(
      estimatedLatencyTier,
      input.latencyRequirement
    );

    const contextPenalty = costBreakdown.exceedsContextWindow ? -40 : 0;
    const rawScore =
      costScore * weights.cost +
      qualityScore * weights.quality +
      latencyScore * weights.latency +
      contextPenalty;

    const withinBudget =
      input.monthlyBudgetUsd !== null
        ? costBreakdown.monthlyTotalCost <= input.monthlyBudgetUsd
        : null;
    const budgetDeltaUsd =
      input.monthlyBudgetUsd !== null
        ? costBreakdown.monthlyTotalCost - input.monthlyBudgetUsd
        : null;

    return {
      model,
      score: Math.max(0, Math.min(100, Math.round(rawScore))),
      costScore,
      qualityScore,
      latencyScore,
      estimatedLatencyTier,
      costBreakdown,
      withinBudget,
      budgetDeltaUsd,
    };
  });

  // Sort best overall first; tie-break by lowest cost then largest context
  const rankedByScore = [...scoredPool].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.costBreakdown.monthlyTotalCost !== b.costBreakdown.monthlyTotalCost) {
      return a.costBreakdown.monthlyTotalCost - b.costBreakdown.monthlyTotalCost;
    }
    return b.model.contextWindow - a.model.contextWindow;
  });

  // Flagship baseline for savings reference (most expensive flagship in pool)
  const flagshipCandidates = pool
    .filter((item) => item.model.qualityTier === 'flagship')
    .sort((a, b) => b.costBreakdown.monthlyTotalCost - a.costBreakdown.monthlyTotalCost);
  const baselineEntry =
    flagshipCandidates[0] ??
    [...pool].sort(
      (a, b) => b.costBreakdown.monthlyTotalCost - a.costBreakdown.monthlyTotalCost
    )[0];
  const flagshipBaselineModel = baselineEntry.model;
  const flagshipBaselineMonthlyCost = baselineEntry.costBreakdown.monthlyTotalCost;

  // Select up to 3 diverse recommendations
  const chosen: Array<{ candidate: ScoredCandidate; roleLabel: string }> = [];
  const chosenIds = new Set<string>();

  if (rankedByScore.length > 0) {
    chosen.push({ candidate: rankedByScore[0], roleLabel: 'Best Overall Match' });
    chosenIds.add(rankedByScore[0].model.modelId);
  }

  const primary = chosen[0]?.candidate;

  // Slot 2: Cost-saver alternative (cheaper than primary if possible, otherwise cheapest remaining)
  if (primary) {
    const cheaperRemaining = [...scoredPool]
      .filter(
        (c) =>
          !chosenIds.has(c.model.modelId) &&
          c.costBreakdown.monthlyTotalCost < primary.costBreakdown.monthlyTotalCost
      )
      .sort(
        (a, b) =>
          a.costBreakdown.monthlyTotalCost - b.costBreakdown.monthlyTotalCost ||
          b.score - a.score
      );

    if (cheaperRemaining.length > 0) {
      chosen.push({
        candidate: cheaperRemaining[0],
        roleLabel: 'Cost-Saver Alternative',
      });
      chosenIds.add(cheaperRemaining[0].model.modelId);
    } else {
      const nextBest = rankedByScore.find((c) => !chosenIds.has(c.model.modelId));
      if (nextBest) {
        chosen.push({
          candidate: nextBest,
          roleLabel: 'Runner-Up Match',
        });
        chosenIds.add(nextBest.model.modelId);
      }
    }
  }

  // Slot 3: Higher-capability or balanced alternative
  if (primary) {
    const primaryTierRank = QUALITY_TIER_RANK[primary.model.qualityTier];
    const higherOrBalanced = rankedByScore.filter(
      (c) =>
        !chosenIds.has(c.model.modelId) &&
        (primaryTierRank < 3
          ? QUALITY_TIER_RANK[c.model.qualityTier] > primaryTierRank
          : QUALITY_TIER_RANK[c.model.qualityTier] === 2)
    );

    const thirdCandidate =
      higherOrBalanced[0] ?? rankedByScore.find((c) => !chosenIds.has(c.model.modelId));

    if (thirdCandidate) {
      const thirdRole =
        QUALITY_TIER_RANK[thirdCandidate.model.qualityTier] > primaryTierRank
          ? 'Higher-Tier Option'
          : thirdCandidate.estimatedLatencyTier === 'ultra-low' &&
              primary.estimatedLatencyTier !== 'ultra-low'
            ? 'Ultra-Low Latency Option'
            : 'Balanced Alternative';
      chosen.push({
        candidate: thirdCandidate,
        roleLabel: thirdRole,
      });
      chosenIds.add(thirdCandidate.model.modelId);
    }
  }

  const recommendations: ModelRecommendation[] = chosen.map(
    ({ candidate, roleLabel }, index) => {
      const monthlyCost = candidate.costBreakdown.monthlyTotalCost;
      const savingsVsFlagshipUsd = flagshipBaselineMonthlyCost - monthlyCost;
      const savingsVsFlagshipPercent =
        flagshipBaselineMonthlyCost > 0
          ? (savingsVsFlagshipUsd / flagshipBaselineMonthlyCost) * 100
          : 0;

      const primaryMonthlyCost = primary
        ? primary.costBreakdown.monthlyTotalCost
        : monthlyCost;
      const savingsVsPrimaryUsd = primaryMonthlyCost - monthlyCost;
      const savingsVsPrimaryPercent =
        primaryMonthlyCost > 0 ? (savingsVsPrimaryUsd / primaryMonthlyCost) * 100 : 0;

      const { reasons, tradeoffs } = buildRecommendationExplanation(
        candidate,
        input,
        roleLabel,
        savingsVsFlagshipUsd,
        savingsVsFlagshipPercent
      );

      return {
        model: candidate.model,
        rank: index + 1,
        roleLabel,
        score: candidate.score,
        costScore: candidate.costScore,
        qualityScore: candidate.qualityScore,
        latencyScore: candidate.latencyScore,
        estimatedLatencyTier: candidate.estimatedLatencyTier,
        costBreakdown: candidate.costBreakdown,
        withinBudget: candidate.withinBudget,
        budgetDeltaUsd: candidate.budgetDeltaUsd,
        savingsVsFlagshipUsd,
        savingsVsFlagshipPercent,
        savingsVsPrimaryUsd,
        savingsVsPrimaryPercent,
        reasons,
        tradeoffs,
      };
    }
  );

  const summaryNote =
    eligibleContext.length === 0
      ? `Warning: Requested ${(input.inputTokensPerRequest + input.outputTokensPerRequest).toLocaleString()} tokens/req exceeds every model's context window in the dataset. Results show largest-context fallbacks.`
      : `Evaluated ${evaluated.length} verified models (${eligibleContext.length} fit the requested context size) using deterministic pricing calculations and rule-based quality/latency heuristics.`;

  return {
    input,
    mode,
    flagshipBaselineModel,
    flagshipBaselineMonthlyCost,
    recommendations,
    allEvaluatedCount: evaluated.length,
    eligibleContextCount: eligibleContext.length,
    summaryNote,
  };
}
