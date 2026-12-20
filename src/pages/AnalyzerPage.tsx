import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Share2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AIIntakeSection } from '../components/AIIntakeSection';
import { LeadCaptureSection } from '../components/LeadCaptureSection';
import { ModelComparator } from '../components/ModelComparator';
import { MonthlyCostCalculator } from '../components/MonthlyCostCalculator';
import { LLM_PRICING_DATASET } from '../data/llmPricing';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useLocalStorage } from '../hooks/useLocalStorage';
import type { WorkloadIntakeInput } from '../types/intake';
import type { LLMModelPricing, LLMProviderId } from '../types/pricing';
import { findModelById } from '../utils/comparatorHelpers';
import { createSharedReport } from '../services/reportService';
import {
  createEditableWorkloadLine,
  evaluateAllWorkloadLines,
  getDefaultWorkloadLines,
  getUniqueWorkloadName,
  isValidStoredWorkloadLines,
  type EditableWorkloadLine,
} from '../utils/workloadHelpers';

const DEFAULT_COMPARED_IDS = ['gpt-6.2-sol', 'claude-sonnet-5-5', 'gemini-3.8-flash'];

function isValidComparedIds(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length > 3) {
    return false;
  }
  const seen = new Set<string>();
  return value.every((item) => {
    if (typeof item !== 'string' || seen.has(item)) {
      return false;
    }
    seen.add(item);
    return findModelById(LLM_PRICING_DATASET, item) !== undefined;
  });
}

export function AnalyzerPage() {
  useDocumentTitle('Model Comparator & Cost Calculator — TokenWise');

  const [comparedModelIds, setComparedModelIds] = useLocalStorage<string[]>(
    'tokenwise:compared-models:v1',
    DEFAULT_COMPARED_IDS,
    isValidComparedIds
  );

  const [workloadLines, setWorkloadLines] = useLocalStorage<EditableWorkloadLine[]>(
    'tokenwise:workload-lines:v1',
    getDefaultWorkloadLines(),
    isValidStoredWorkloadLines
  );

  const comparatorSectionRef = useRef<HTMLDivElement>(null);
  const calculatorSectionRef = useRef<HTMLDivElement>(null);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharePath, setSharePath] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  async function handleGenerateShareLink() {
    setShareLoading(true);
    setShareError(null);
    try {
      const { evaluated, summary: portfolio } = evaluateAllWorkloadLines(workloadLines);
      const validResults = evaluated
        .map((e) => e.result)
        .filter((r): r is NonNullable<typeof r> => r !== null);
      const totalMonthlyCostUsd = portfolio.totalMonthlyCost;
      const optimizedMonthlyCostUsd = Math.round(totalMonthlyCostUsd * 0.65 * 100) / 100;
      const estimatedMonthlySavingsUsd = Math.max(
        0,
        Math.round((totalMonthlyCostUsd - optimizedMonthlyCostUsd) * 100) / 100
      );
      const savingsPercent =
        totalMonthlyCostUsd > 0
          ? Math.round((estimatedMonthlySavingsUsd / totalMonthlyCostUsd) * 100)
          : 0;

      const res = await createSharedReport({
        title: 'TokenWise LLM Cost Optimization Report',
        totalMonthlyCostUsd,
        optimizedMonthlyCostUsd,
        estimatedMonthlySavingsUsd,
        savingsPercent,
        workloadLines: validResults.map((item) => ({
          id: item.line.id,
          label: item.line.name,
          modelName: item.model.displayName,
          provider: item.model.provider,
          requestsPerDay: Math.round(item.line.monthlyRequests / 30),
          avgInputTokens: item.line.avgInputTokens,
          avgOutputTokens: item.line.avgOutputTokens,
          monthlyCostUsd: item.monthlyTotalCost,
        })),
        recommendations: comparedModelIds
          .map((id) => findModelById(LLM_PRICING_DATASET, id))
          .filter((m): m is LLMModelPricing => Boolean(m))
          .map((m) => ({
            modelName: m.displayName,
            provider: m.provider,
            reason: `Compared candidate (${m.qualityTier ?? 'balanced'} tier)`,
          })),
        generatedAt: new Date().toISOString(),
      });

      if (res.sharePath) {
        setSharePath(res.sharePath);
      }
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : 'Unable to create shareable link.'
      );
    } finally {
      setShareLoading(false);
    }
  }

  async function handleCopyShareUrl() {
    if (!sharePath) return;
    const fullUrl = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareCopied(false);
    }
  }

  const handleUseModelInCalculator = (model: LLMModelPricing) => {
    setWorkloadLines((prev) => [
      ...prev,
      createEditableWorkloadLine({
        name: getUniqueWorkloadName(prev, `${model.displayName} Workload`),
        provider: model.provider,
        modelId: model.modelId,
      }),
    ]);

    calculatorSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const handleApplyIntakeToCalculator = (
    workload: WorkloadIntakeInput,
    recommendedModelId: string,
    recommendedProvider: LLMProviderId
  ) => {
    setWorkloadLines((prev) => [
      ...prev,
      createEditableWorkloadLine({
        name: getUniqueWorkloadName(prev, workload.workloadName),
        provider: recommendedProvider,
        modelId: recommendedModelId,
        monthlyRequestsRaw: String(workload.monthlyRequests),
        avgInputTokensRaw: String(workload.inputTokensPerRequest),
        avgOutputTokensRaw: String(workload.outputTokensPerRequest),
      }),
    ]);

    calculatorSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const handleCompareRecommendedModels = (modelIds: string[]) => {
    const validIds = modelIds
      .filter((id) => findModelById(LLM_PRICING_DATASET, id) !== undefined)
      .slice(0, 3);
    if (validIds.length > 0) {
      setComparedModelIds(validIds);
      comparatorSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-indigo-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Overview
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Model Comparator &amp; Monthly Cost Calculator
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Compare verified provider rates side by side, run rule-based AI intake
            routing, and model deterministic monthly API spend across multiple workloads.
          </p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5 text-xs text-slate-400 sm:max-w-xs">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
          <span>
            Rates are deterministic per-1M token figures verified on 2026-12-15/16.
            Quality tiers are provisional.
          </span>
        </div>
      </div>

      <div ref={comparatorSectionRef}>
        <ModelComparator
          comparedModelIds={comparedModelIds}
          onChangeComparedModelIds={setComparedModelIds}
          onUseModelInCalculator={handleUseModelInCalculator}
        />
      </div>

      <AIIntakeSection
        onApplyToCalculator={handleApplyIntakeToCalculator}
        onCompareModels={handleCompareRecommendedModels}
      />

      <div ref={calculatorSectionRef}>
        <MonthlyCostCalculator lines={workloadLines} onChangeLines={setWorkloadLines} />
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Shareable Public Report</h2>
            <p className="mt-1 text-sm text-slate-400">
              Generate a privacy-safe, read-only snapshot of your workload costs and model
              recommendations.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateShareLink}
            disabled={shareLoading || workloadLines.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {shareLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Generating Link...
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Generate Shareable Link
              </>
            )}
          </button>
        </div>

        {shareError && (
          <p className="mt-3 text-sm text-rose-400" role="alert">
            {shareError}
          </p>
        )}

        {sharePath && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Shareable Report Ready
              </p>
              <p className="mt-1 truncate font-mono text-xs text-slate-200">
                {typeof window !== 'undefined'
                  ? `${window.location.origin}${sharePath}`
                  : sharePath}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-slate-600"
              >
                {shareCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Shareable Link
                  </>
                )}
              </button>
              <Link
                to={sharePath}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                View Report
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </section>

      <LeadCaptureSection />
    </div>
  );
}
