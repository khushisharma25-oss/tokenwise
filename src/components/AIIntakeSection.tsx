import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  Check,
  CheckCircle2,
  Cpu,
  Info,
  Loader2,
  Plus,
  Scale,
  Sparkles,
  TrendingDown,
  Wand2,
} from 'lucide-react';
import { LLM_PRICING_DATASET } from '../data/llmPricing';
import {
  AIIntakeError,
  aiIntakeService as defaultIntakeService,
} from '../services/aiIntakeService';
import type {
  AIIntakeService,
  AIIntakeStatus,
  ApplicationType,
  BudgetPreference,
  EditableExtractedWorkload,
  LatencyRequirement,
  QualityRequirement,
  RoutingAnalysisResult,
  WorkloadIntakeInput,
} from '../types/intake';
import type { LLMProviderId, QualityTier } from '../types/pricing';
import {
  formatContextWindow,
  formatTokenRateUsd,
  formatUsd,
} from '../utils/costCalculator';
import {
  createEmptyEditableWorkload,
  INTAKE_PRESETS,
  MAX_INTAKE_DESCRIPTION_LENGTH,
  parseDescriptionToExtractedWorkload,
  parseEditableExtractedWorkload,
  qualityRequirementToTier,
  toEditableExtractedWorkload,
  validateEditableExtractedWorkload,
  validateIntakeDescription,
  type ExtractedWorkloadValidationErrors,
} from '../utils/intakeHelpers';
import {
  analyzeAndRecommendModels,
  APPLICATION_TYPE_LABELS,
  ESTIMATED_LATENCY_LABELS,
  LATENCY_REQUIREMENT_LABELS,
  QUALITY_REQUIREMENT_LABELS,
} from '../utils/routingEngine';
import { Button } from './Button';

interface AIIntakeSectionProps {
  intakeService?: AIIntakeService;
  onApplyToCalculator: (
    workload: WorkloadIntakeInput,
    recommendedModelId: string,
    recommendedProvider: LLMProviderId
  ) => void;
  onCompareModels?: (modelIds: string[]) => void;
}

const APPLICATION_OPTIONS = Object.entries(APPLICATION_TYPE_LABELS) as Array<
  [ApplicationType, string]
>;
const LATENCY_OPTIONS = Object.entries(LATENCY_REQUIREMENT_LABELS) as Array<
  [LatencyRequirement, string]
>;
const QUALITY_OPTIONS = Object.entries(QUALITY_REQUIREMENT_LABELS) as Array<
  [QualityRequirement, string]
>;

const BUDGET_OPTIONS: Array<{ value: BudgetPreference; label: string }> = [
  { value: 'cost-effective', label: 'Cost-effective (minimize spend)' },
  { value: 'balanced', label: 'Balanced (cost & capability)' },
  { value: 'performance-first', label: 'Performance-first (maximize capability)' },
];

const TIER_LABELS: Record<QualityTier, string> = {
  flagship: 'Flagship',
  'mid-tier': 'Mid-tier',
  smallest: 'Smallest',
};

const TIER_BADGES: Record<QualityTier, string> = {
  flagship: 'border-purple-400/35 bg-purple-500/15 text-purple-200',
  'mid-tier': 'border-blue-400/35 bg-blue-500/15 text-blue-200',
  smallest: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
};

export function AIIntakeSection({
  intakeService = defaultIntakeService,
  onApplyToCalculator,
  onCompareModels,
}: AIIntakeSectionProps) {
  const [description, setDescription] = useState('');
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [status, setStatus] = useState<AIIntakeStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [editableFields, setEditableFields] = useState<EditableExtractedWorkload>(() =>
    createEmptyEditableWorkload()
  );
  const [fieldErrors, setFieldErrors] = useState<ExtractedWorkloadValidationErrors>({});
  const [showFieldErrors, setShowFieldErrors] = useState(false);

  const [analysisResult, setAnalysisResult] = useState<RoutingAnalysisResult | null>(
    null
  );
  const [selectedReviewModelId, setSelectedReviewModelId] = useState<string | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  const handleDescriptionChange = (value: string) => {
    setDescription(value);
    if (descriptionError) {
      setDescriptionError(validateIntakeDescription(value));
    }
  };

  const handleUsePreset = (presetDescription: string) => {
    setDescription(presetDescription);
    setDescriptionError(null);
    const extracted = parseDescriptionToExtractedWorkload(presetDescription);
    const nextFields = toEditableExtractedWorkload(extracted);
    setEditableFields(nextFields);
    setFieldErrors({});
    setShowFieldErrors(false);
    setStatus('rule-based');
    setStatusMessage(
      'Preset loaded and parsed locally using rule-based keyword & number matching (no live AI API connected). Review fields or click Analyze & Recommend Models.'
    );
  };

  const handleExtractFromDescription = async () => {
    const validationError = validateIntakeDescription(description);
    if (validationError) {
      setDescriptionError(validationError);
      return;
    }

    setDescriptionError(null);
    setStatus('loading');
    setStatusMessage(null);

    if (!intakeService.isConnected) {
      const extracted = parseDescriptionToExtractedWorkload(description);
      const nextFields = toEditableExtractedWorkload(extracted);
      setEditableFields(nextFields);
      setFieldErrors({});
      setShowFieldErrors(false);
      setStatus('rule-based');
      setStatusMessage(
        'Extracted locally with transparent rule-based matching (no live AI API configured). Review or adjust the structured fields before analyzing.'
      );
      return;
    }

    try {
      const response = await intakeService.analyzeWorkload(description);
      setEditableFields(toEditableExtractedWorkload(response.extracted));
      setFieldErrors({});
      setShowFieldErrors(false);
      setStatus('success');
      setStatusMessage(
        'Workload parameters extracted from AI backend. Review fields and click Analyze & Recommend Models.'
      );
    } catch (err) {
      if (err instanceof AIIntakeError) {
        setStatus('error');
        setStatusMessage(err.message);
      } else {
        setStatus('error');
        setStatusMessage(
          err instanceof Error ? err.message : 'Unable to analyze workload description.'
        );
      }
    }
  };

  const handleFieldChange = <K extends keyof EditableExtractedWorkload>(
    key: K,
    value: EditableExtractedWorkload[K]
  ) => {
    const next: EditableExtractedWorkload = { ...editableFields, [key]: value };
    if (key === 'qualityRequirement') {
      next.preferredQualityTier = qualityRequirementToTier(value as QualityRequirement);
    }
    setEditableFields(next);
    setAppliedBanner(null);
    if (showFieldErrors) {
      setFieldErrors(validateEditableExtractedWorkload(next));
    }
  };

  const handleAnalyzeAndRecommend = () => {
    const nextErrors = validateEditableExtractedWorkload(editableFields);
    setFieldErrors(nextErrors);
    setShowFieldErrors(true);
    setAppliedBanner(null);

    const parsed = parseEditableExtractedWorkload(editableFields, description);
    if (!parsed) {
      return;
    }

    const result = analyzeAndRecommendModels(
      parsed,
      LLM_PRICING_DATASET,
      intakeService.isConnected ? 'backend-ai' : 'rule-based'
    );
    setAnalysisResult(result);
    setSelectedReviewModelId(result.recommendations[0]?.model.modelId ?? null);
  };

  const selectedRecommendation =
    analysisResult?.recommendations.find(
      (rec) => rec.model.modelId === selectedReviewModelId
    ) ?? analysisResult?.recommendations[0];

  const handleApplySelectedRecommendation = () => {
    if (!analysisResult || !selectedRecommendation) return;

    onApplyToCalculator(
      analysisResult.input,
      selectedRecommendation.model.modelId,
      selectedRecommendation.model.provider
    );

    setAppliedBanner(
      `Applied "${analysisResult.input.workloadName}" with ${selectedRecommendation.model.displayName} (${formatUsd(selectedRecommendation.costBreakdown.monthlyTotalCost)}/mo) to the Monthly Cost Calculator below.`
    );
  };

  const isLoading = status === 'loading';

  const maxAlternativeSavings =
    analysisResult && analysisResult.recommendations.length > 0
      ? Math.max(...analysisResult.recommendations.map((r) => r.savingsVsFlagshipUsd))
      : 0;

  return (
    <section
      id="ai-intake-routing"
      aria-labelledby="ai-intake-heading"
      className="overflow-hidden rounded-2xl border border-indigo-400/25 bg-[#0b1126]/90 p-5 shadow-xl sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-purple-300 uppercase">
            <Sparkles className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
            <span>Stage 4 · AI Intake &amp; Model Routing</span>
          </div>
          <h2
            id="ai-intake-heading"
            className="mt-1 text-xl font-bold tracking-tight text-white"
          >
            Describe requirements &amp; review model recommendations
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Capture application goals, traffic, budget, latency, and quality targets to
            compare suitable models and potential savings before applying.
          </p>
        </div>

        <span
          className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
            intakeService.isConnected
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              intakeService.isConnected ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            aria-hidden="true"
          />
          {intakeService.isConnected
            ? 'AI Backend: Connected'
            : 'Rule-Based Mode (No Live AI API)'}
        </span>
      </div>

      {/* Split Layout: Plain-English Brief vs Structured Intake Form */}
      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Application & Business Description */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/55 p-4 sm:p-5 lg:col-span-5">
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="ai-intake-description"
                className="text-xs font-semibold tracking-wide text-slate-300 uppercase"
              >
                1. Application &amp; Business Brief
              </label>
            </div>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {INTAKE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleUsePreset(preset.description)}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-200 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <Wand2 className="h-3 w-3" aria-hidden="true" />
                  {preset.label}
                </button>
              ))}
            </div>

            <textarea
              id="ai-intake-description"
              rows={6}
              value={description}
              maxLength={MAX_INTAKE_DESCRIPTION_LENGTH}
              aria-invalid={Boolean(descriptionError)}
              aria-describedby={
                descriptionError
                  ? 'ai-intake-description-error'
                  : 'ai-intake-description-hint'
              }
              onChange={(e) => handleDescriptionChange(e.target.value)}
              placeholder="Describe your AI application, monthly traffic, prompt/output sizes, monthly budget, latency target, and quality goals..."
              className={`w-full resize-y rounded-xl border bg-slate-900/90 px-3.5 py-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 ${
                descriptionError
                  ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                  : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
              }`}
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              {descriptionError ? (
                <p
                  id="ai-intake-description-error"
                  role="alert"
                  className="flex items-center gap-1 text-rose-300"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{descriptionError}</span>
                </p>
              ) : (
                <p id="ai-intake-description-hint" className="text-slate-500">
                  Optional: extract parameters into the form, or edit fields directly.
                </p>
              )}
              <span className="font-mono text-slate-500">
                {description.length}/{MAX_INTAKE_DESCRIPTION_LENGTH}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <Button
              type="button"
              variant="secondary"
              onClick={handleExtractFromDescription}
              disabled={isLoading}
              className="w-full disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Extracting Requirements...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                  Extract Fields from Brief
                </>
              )}
            </Button>

            {status === 'rule-based' && statusMessage && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-3 text-xs leading-relaxed text-indigo-200"
              >
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300"
                  aria-hidden="true"
                />
                <span>{statusMessage}</span>
              </div>
            )}

            {status === 'error' && statusMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-300"
                  aria-hidden="true"
                />
                <span>{statusMessage}</span>
              </div>
            )}

            {status === 'success' && statusMessage && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-200"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
                  aria-hidden="true"
                />
                <span>{statusMessage}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Structured Workload Intake Parameters */}
        <div className="rounded-xl border border-indigo-400/20 bg-gradient-to-br from-indigo-950/35 via-[#0d1533] to-blue-950/25 p-4 sm:p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wider text-indigo-300 uppercase">
              2. Workload &amp; Routing Requirements
            </span>
            <span className="rounded-full border border-slate-700/80 bg-slate-900/80 px-2.5 py-0.5 text-[11px] text-slate-400">
              {status === 'success'
                ? 'Populated by AI'
                : status === 'rule-based'
                  ? 'Parsed Locally (Editable)'
                  : 'Ready for Analysis'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="intake-workload-name"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Workload Name
              </label>
              <input
                id="intake-workload-name"
                type="text"
                value={editableFields.workloadName}
                aria-invalid={Boolean(fieldErrors.workloadName)}
                aria-describedby={
                  fieldErrors.workloadName ? 'intake-workload-name-err' : undefined
                }
                onChange={(e) => handleFieldChange('workloadName', e.target.value)}
                placeholder="e.g. Customer Support Triage"
                className={`w-full rounded-xl border bg-slate-900/90 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 ${
                  fieldErrors.workloadName
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {fieldErrors.workloadName && (
                <p
                  id="intake-workload-name-err"
                  role="alert"
                  className="mt-1 text-[11px] text-rose-300"
                >
                  {fieldErrors.workloadName}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <label
                htmlFor="intake-application-type"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Application Type
              </label>
              <select
                id="intake-application-type"
                value={editableFields.applicationType}
                onChange={(e) =>
                  handleFieldChange('applicationType', e.target.value as ApplicationType)
                }
                className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
              >
                {APPLICATION_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="intake-monthly-requests"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Expected Monthly Requests
              </label>
              <input
                id="intake-monthly-requests"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={editableFields.monthlyRequestsRaw}
                aria-invalid={Boolean(fieldErrors.monthlyRequests)}
                aria-describedby={
                  fieldErrors.monthlyRequests ? 'intake-monthly-requests-err' : undefined
                }
                onChange={(e) => handleFieldChange('monthlyRequestsRaw', e.target.value)}
                placeholder="150000"
                className={`w-full rounded-xl border bg-slate-900/90 px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 ${
                  fieldErrors.monthlyRequests
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {fieldErrors.monthlyRequests && (
                <p
                  id="intake-monthly-requests-err"
                  role="alert"
                  className="mt-1 text-[11px] text-rose-300"
                >
                  {fieldErrors.monthlyRequests}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="intake-monthly-budget"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Monthly Budget Target (USD, optional)
              </label>
              <input
                id="intake-monthly-budget"
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                value={editableFields.monthlyBudgetRaw}
                aria-invalid={Boolean(fieldErrors.monthlyBudget)}
                aria-describedby={
                  fieldErrors.monthlyBudget ? 'intake-monthly-budget-err' : undefined
                }
                onChange={(e) => handleFieldChange('monthlyBudgetRaw', e.target.value)}
                placeholder="e.g. 150 (leave blank for none)"
                className={`w-full rounded-xl border bg-slate-900/90 px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 ${
                  fieldErrors.monthlyBudget
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {fieldErrors.monthlyBudget && (
                <p
                  id="intake-monthly-budget-err"
                  role="alert"
                  className="mt-1 text-[11px] text-rose-300"
                >
                  {fieldErrors.monthlyBudget}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="intake-input-tokens"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Avg Input Tokens / Request
              </label>
              <input
                id="intake-input-tokens"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={editableFields.inputTokensPerRequestRaw}
                aria-invalid={Boolean(fieldErrors.inputTokensPerRequest)}
                aria-describedby={
                  fieldErrors.inputTokensPerRequest
                    ? 'intake-input-tokens-err'
                    : undefined
                }
                onChange={(e) =>
                  handleFieldChange('inputTokensPerRequestRaw', e.target.value)
                }
                placeholder="1800"
                className={`w-full rounded-xl border bg-slate-900/90 px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 ${
                  fieldErrors.inputTokensPerRequest
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {fieldErrors.inputTokensPerRequest && (
                <p
                  id="intake-input-tokens-err"
                  role="alert"
                  className="mt-1 text-[11px] text-rose-300"
                >
                  {fieldErrors.inputTokensPerRequest}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="intake-output-tokens"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Avg Output Tokens / Request
              </label>
              <input
                id="intake-output-tokens"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={editableFields.outputTokensPerRequestRaw}
                aria-invalid={Boolean(fieldErrors.outputTokensPerRequest)}
                aria-describedby={
                  fieldErrors.outputTokensPerRequest
                    ? 'intake-output-tokens-err'
                    : undefined
                }
                onChange={(e) =>
                  handleFieldChange('outputTokensPerRequestRaw', e.target.value)
                }
                placeholder="450"
                className={`w-full rounded-xl border bg-slate-900/90 px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 ${
                  fieldErrors.outputTokensPerRequest
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {fieldErrors.outputTokensPerRequest && (
                <p
                  id="intake-output-tokens-err"
                  role="alert"
                  className="mt-1 text-[11px] text-rose-300"
                >
                  {fieldErrors.outputTokensPerRequest}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <label
                htmlFor="intake-latency-req"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Latency Requirement
              </label>
              <select
                id="intake-latency-req"
                value={editableFields.latencyRequirement}
                onChange={(e) =>
                  handleFieldChange(
                    'latencyRequirement',
                    e.target.value as LatencyRequirement
                  )
                }
                className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
              >
                {LATENCY_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="intake-quality-req"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Quality Requirement
              </label>
              <select
                id="intake-quality-req"
                value={editableFields.qualityRequirement}
                onChange={(e) =>
                  handleFieldChange(
                    'qualityRequirement',
                    e.target.value as QualityRequirement
                  )
                }
                className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
              >
                {QUALITY_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label
                htmlFor="intake-budget-preference"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Optimization Priority
              </label>
              <select
                id="intake-budget-preference"
                value={editableFields.budgetPreference}
                onChange={(e) =>
                  handleFieldChange(
                    'budgetPreference',
                    e.target.value as BudgetPreference
                  )
                }
                className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
              >
                {BUDGET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
            <span className="text-xs text-slate-400">
              Scores {LLM_PRICING_DATASET.length} verified models so you can review
              recommendations before applying.
            </span>
            <Button type="button" onClick={handleAnalyzeAndRecommend}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Analyze &amp; Recommend Models
            </Button>
          </div>
        </div>
      </div>

      {/* Stage 4 Recommendations & Review Panel */}
      {analysisResult && (
        <div
          aria-live="polite"
          className="mt-6 space-y-5 rounded-2xl border border-indigo-400/25 bg-slate-950/65 p-4 sm:p-5"
        >
          {/* Transparency Banner + Savings Headline */}
          <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-200">
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  3. Review Routing Recommendations
                </span>
                <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
                  {analysisResult.mode === 'rule-based'
                    ? 'Transparent Rule-Based Scoring (No Live AI API)'
                    : 'AI-Assisted + Deterministic Pricing'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                {analysisResult.summaryNote} Latency tiers are heuristic estimates; unit
                pricing uses verified provider rates.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-2.5">
              <TrendingDown
                className="h-5 w-5 shrink-0 text-emerald-300"
                aria-hidden="true"
              />
              <div>
                <span className="block text-[11px] font-medium text-emerald-200">
                  Max Savings vs Flagship (
                  {analysisResult.flagshipBaselineModel.displayName})
                </span>
                <span className="font-mono text-sm font-bold text-white">
                  Up to {formatUsd(maxAlternativeSavings)}/mo
                  {analysisResult.flagshipBaselineMonthlyCost > 0 && (
                    <span className="ml-1.5 text-xs font-normal text-emerald-300">
                      (
                      {Math.round(
                        (maxAlternativeSavings /
                          analysisResult.flagshipBaselineMonthlyCost) *
                          100
                      )}
                      % lower than {formatUsd(analysisResult.flagshipBaselineMonthlyCost)}
                      /mo)
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Recommended Model Cards (Selectable for Review) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {analysisResult.recommendations.map((rec) => {
              const isSelected =
                selectedRecommendation?.model.modelId === rec.model.modelId;
              return (
                <div
                  key={rec.model.modelId}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition-all sm:p-5 ${
                    isSelected
                      ? 'border-indigo-400 bg-gradient-to-b from-indigo-950/60 to-[#090f24] ring-2 ring-indigo-400/35'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-200">
                          #{rec.rank} · {rec.roleLabel}
                        </span>
                        <h3 className="mt-2 text-base font-bold text-white">
                          {rec.model.displayName}
                        </h3>
                        <p className="font-mono text-xs break-all text-slate-400">
                          {rec.model.providerDisplayName} · {rec.model.modelId}
                        </p>
                      </div>

                      <span className="rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-300">
                        {rec.score}/100
                      </span>
                    </div>

                    {/* Metadata badges */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${TIER_BADGES[rec.model.qualityTier]}`}
                      >
                        {TIER_LABELS[rec.model.qualityTier]} (Provisional)
                      </span>
                      <span className="rounded-full border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300">
                        {ESTIMATED_LATENCY_LABELS[rec.estimatedLatencyTier]}
                      </span>
                      <span className="rounded-full border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                        {formatContextWindow(rec.model.contextWindow)} ctx
                      </span>
                    </div>

                    {/* Monthly Cost & Savings Box */}
                    <div className="mt-4 rounded-xl border border-indigo-400/20 bg-slate-950/65 p-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-400">Est. Monthly Cost</span>
                        <span className="font-mono text-xl font-extrabold text-white">
                          {formatUsd(rec.costBreakdown.monthlyTotalCost)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                          In {formatUsd(rec.costBreakdown.monthlyInputCost)} + Out{' '}
                          {formatUsd(rec.costBreakdown.monthlyOutputCost)}
                        </span>
                        <span className="font-mono text-slate-300">
                          {formatUsd(rec.costBreakdown.estimatedAnnualCost)}/yr
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
                        {rec.withinBudget === true && (
                          <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-200">
                            Within budget
                          </span>
                        )}
                        {rec.withinBudget === false && (
                          <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 font-medium text-rose-200">
                            Over by {formatUsd(rec.budgetDeltaUsd ?? 0)}/mo
                          </span>
                        )}
                        {rec.rank > 1 && rec.savingsVsPrimaryUsd > 0.01 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-200">
                            <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                            Save {formatUsd(rec.savingsVsPrimaryUsd)}/mo (
                            {Math.round(rec.savingsVsPrimaryPercent)}%) vs #1
                          </span>
                        )}
                        {rec.rank > 1 && rec.savingsVsPrimaryUsd < -0.01 && (
                          <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-slate-300">
                            +{formatUsd(Math.abs(rec.savingsVsPrimaryUsd))}/mo vs #1
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Reasons */}
                    <div className="mt-3.5 space-y-1.5">
                      <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                        Why recommended
                      </span>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                        {rec.reasons.map((reason) => (
                          <li key={reason} className="flex items-start gap-1.5">
                            <CheckCircle2
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {rec.tradeoffs.length > 0 && (
                      <div className="mt-3 space-y-1">
                        <span className="text-[11px] font-semibold tracking-wider text-amber-300/90 uppercase">
                          Notes &amp; Trade-offs
                        </span>
                        <ul className="space-y-1 text-[11px] leading-relaxed text-amber-200/90">
                          {rec.tradeoffs.map((note) => (
                            <li key={note} className="flex items-start gap-1.5">
                              <AlertTriangle
                                className="mt-0.5 h-3 w-3 shrink-0 text-amber-300"
                                aria-hidden="true"
                              />
                              <span>{note}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 border-t border-slate-800/80 pt-3">
                    <button
                      type="button"
                      onClick={() => setSelectedReviewModelId(rec.model.modelId)}
                      aria-pressed={isSelected}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        isSelected
                          ? 'border-indigo-400 bg-indigo-500/20 text-white'
                          : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-indigo-400/50 hover:text-white'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      {isSelected ? 'Selected for Apply' : 'Select This Model'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Side-by-Side Comparison Table of Recommended Models */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/50">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Recommended models cost, latency, quality, and savings comparison
              </caption>
              <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                    Recommended Model
                  </th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                    Rates (In / Out per 1M)
                  </th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                    Est. Monthly
                  </th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                    Est. Annual
                  </th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                    Savings vs Flagship
                  </th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                    Latency (Heuristic)
                  </th>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {analysisResult.recommendations.map((rec) => (
                  <tr key={rec.model.modelId} className="text-slate-200">
                    <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                      {rec.model.displayName}{' '}
                      <span className="text-slate-400">({rec.roleLabel})</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                      {formatTokenRateUsd(rec.model.inputPricePer1M)} /{' '}
                      {formatTokenRateUsd(rec.model.outputPricePer1M)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold whitespace-nowrap text-white">
                      {formatUsd(rec.costBreakdown.monthlyTotalCost)}
                    </td>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap text-slate-300">
                      {formatUsd(rec.costBreakdown.estimatedAnnualCost)}
                    </td>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                      {rec.savingsVsFlagshipUsd > 0.01 ? (
                        <span className="text-emerald-300">
                          Save {formatUsd(rec.savingsVsFlagshipUsd)}/mo (
                          {Math.round(rec.savingsVsFlagshipPercent)}%)
                        </span>
                      ) : (
                        <span className="text-slate-400">Flagship baseline</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-300">
                      {ESTIMATED_LATENCY_LABELS[rec.estimatedLatencyTier]}
                    </td>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap text-indigo-300">
                      {rec.score}/100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Review & Apply Bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-indigo-400/25 bg-indigo-950/35 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-300">
              {selectedRecommendation ? (
                <span>
                  Ready to apply{' '}
                  <strong className="text-white">
                    {selectedRecommendation.model.displayName}
                  </strong>{' '}
                  (
                  <span className="font-mono text-indigo-300">
                    {selectedRecommendation.model.modelId}
                  </span>
                  ) for{' '}
                  <strong className="text-white">
                    {analysisResult.input.workloadName}
                  </strong>{' '}
                  at{' '}
                  <strong className="font-mono text-emerald-300">
                    {formatUsd(selectedRecommendation.costBreakdown.monthlyTotalCost)}/mo
                  </strong>
                  .
                </span>
              ) : (
                <span>Select a recommendation above to apply it.</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onCompareModels && analysisResult.recommendations.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    onCompareModels(
                      analysisResult.recommendations.map((r) => r.model.modelId)
                    )
                  }
                >
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  Compare These {analysisResult.recommendations.length} Models
                </Button>
              )}

              <Button
                type="button"
                onClick={handleApplySelectedRecommendation}
                disabled={!selectedRecommendation}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Apply Selected to Calculator
              </Button>
            </div>
          </div>

          {appliedBanner && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-xs text-emerald-200"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
                aria-hidden="true"
              />
              <span>{appliedBanner}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
