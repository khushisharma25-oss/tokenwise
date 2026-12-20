import { useMemo, useState } from 'react';
import { ArrowRightLeft, ExternalLink, Info, Plus, Scale, Trash2 } from 'lucide-react';
import { LLM_PRICING_DATASET, PROVIDER_METADATA } from '../data/llmPricing';
import type { LLMModelPricing, LLMProviderId, QualityTier } from '../types/pricing';
import {
  addComparedModelId,
  computeModelPriceDifferences,
  findModelById,
  getModelsByProvider,
  MAX_COMPARED_MODELS,
} from '../utils/comparatorHelpers';
import { formatContextWindow, formatTokenRateUsd } from '../utils/costCalculator';
import { Button } from './Button';

interface ModelComparatorProps {
  comparedModelIds: string[];
  onChangeComparedModelIds: (nextIds: string[]) => void;
  onUseModelInCalculator: (model: LLMModelPricing) => void;
}

const QUALITY_TIER_LABELS: Record<QualityTier, string> = {
  flagship: 'Flagship',
  'mid-tier': 'Mid-tier',
  smallest: 'Smallest',
};

const QUALITY_TIER_BADGES: Record<QualityTier, string> = {
  flagship: 'border-purple-400/35 bg-purple-500/15 text-purple-200',
  'mid-tier': 'border-blue-400/35 bg-blue-500/15 text-blue-200',
  smallest: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
};

const PROVIDER_ENTRIES = Object.entries(PROVIDER_METADATA) as Array<
  [LLMProviderId, { displayName: string; officialPricingUrl: string }]
>;

export function ModelComparator({
  comparedModelIds,
  onChangeComparedModelIds,
  onUseModelInCalculator,
}: ModelComparatorProps) {
  const [selectedProvider, setSelectedProvider] = useState<LLMProviderId>('openai');

  const providerModels = useMemo(
    () => getModelsByProvider(LLM_PRICING_DATASET, selectedProvider),
    [selectedProvider]
  );

  const [selectedModelId, setSelectedModelId] = useState<string>(
    () => providerModels[0]?.modelId ?? ''
  );

  const handleProviderChange = (provider: LLMProviderId) => {
    setSelectedProvider(provider);
    const models = getModelsByProvider(LLM_PRICING_DATASET, provider);
    setSelectedModelId(models[0]?.modelId ?? '');
  };

  const activeSelection = useMemo(
    () => findModelById(LLM_PRICING_DATASET, selectedModelId) ?? providerModels[0],
    [selectedModelId, providerModels]
  );

  const comparedModels = useMemo(
    () =>
      comparedModelIds
        .map((id) => findModelById(LLM_PRICING_DATASET, id))
        .filter((m): m is LLMModelPricing => Boolean(m)),
    [comparedModelIds]
  );

  const comparisonMetrics = useMemo(
    () => computeModelPriceDifferences(comparedModels),
    [comparedModels]
  );

  const isAlreadyCompared =
    activeSelection !== undefined && comparedModelIds.includes(activeSelection.modelId);

  const handleAddToCompare = () => {
    if (!activeSelection) return;
    onChangeComparedModelIds(
      addComparedModelId(comparedModelIds, activeSelection.modelId)
    );
  };

  const handleRemoveFromCompare = (modelId: string) => {
    onChangeComparedModelIds(comparedModelIds.filter((id) => id !== modelId));
  };

  const emptySlotsCount = Math.max(0, MAX_COMPARED_MODELS - comparedModels.length);

  return (
    <section
      aria-labelledby="comparator-heading"
      className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0b1126]/85 p-5 shadow-xl sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-indigo-400 uppercase">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Model Comparator</span>
          </div>
          <h2
            id="comparator-heading"
            className="mt-1 text-xl font-bold tracking-tight text-white"
          >
            Compare up to {MAX_COMPARED_MODELS} AI models side by side
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Select a provider and model to inspect verified per-1M token pricing, context
            window, and provisional quality tiers.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1 font-mono">
            {comparedModels.length} / {MAX_COMPARED_MODELS} selected
          </span>
          {comparedModels.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeComparedModelIds([])}
              className="rounded-lg border border-slate-800 px-2.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Input Selection Bar (clearly styled as user inputs) */}
      <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
            Select Provider &amp; Model
          </span>
          {comparedModels.length >= MAX_COMPARED_MODELS && !isAlreadyCompared && (
            <span className="text-xs text-amber-300">
              3 models selected — adding another replaces the oldest slot.
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="min-w-0 md:col-span-4">
            <label
              htmlFor="comparator-provider"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              AI Provider
            </label>
            <select
              id="comparator-provider"
              value={selectedProvider}
              onChange={(e) => handleProviderChange(e.target.value as LLMProviderId)}
              className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 transition-colors focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
            >
              {PROVIDER_ENTRIES.map(([id, meta]) => (
                <option key={id} value={id}>
                  {meta.displayName}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 md:col-span-5">
            <label
              htmlFor="comparator-model"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Model
            </label>
            <select
              id="comparator-model"
              value={activeSelection?.modelId ?? ''}
              onChange={(e) => setSelectedModelId(e.target.value)}
              className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 transition-colors focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
            >
              {providerModels.map((model) => (
                <option key={model.modelId} value={model.modelId}>
                  {model.displayName} — {formatTokenRateUsd(model.inputPricePer1M)}/
                  {formatTokenRateUsd(model.outputPricePer1M)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex min-w-0 gap-2 md:col-span-3">
            <Button
              type="button"
              onClick={handleAddToCompare}
              disabled={!activeSelection || isAlreadyCompared}
              className="w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {isAlreadyCompared ? 'In Comparison' : 'Add to Compare'}
            </Button>
          </div>
        </div>

        {activeSelection && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-800/70 pt-3 text-xs text-slate-400">
            <span className="font-mono text-indigo-300">{activeSelection.modelId}</span>
            <span>
              Input:{' '}
              <strong className="font-mono text-slate-200">
                {formatTokenRateUsd(activeSelection.inputPricePer1M)}
              </strong>
              /1M
            </span>
            <span>
              Output:{' '}
              <strong className="font-mono text-slate-200">
                {formatTokenRateUsd(activeSelection.outputPricePer1M)}
              </strong>
              /1M
            </span>
            <span>
              Cached:{' '}
              <strong className="font-mono text-slate-200">
                {activeSelection.cachedInputPricePer1M !== null
                  ? `${formatTokenRateUsd(activeSelection.cachedInputPricePer1M)}/1M`
                  : 'N/A'}
              </strong>
            </span>
            <span>
              Context:{' '}
              <strong className="font-mono text-slate-200">
                {formatContextWindow(activeSelection.contextWindow)}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Comparison Cards / Empty State */}
      {comparedModels.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/35 px-6 py-10 text-center">
          <ArrowRightLeft
            className="mx-auto h-8 w-8 text-indigo-400/80"
            aria-hidden="true"
          />
          <h3 className="mt-3 text-base font-semibold text-white">
            No models selected for comparison
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Choose a provider and model above and click{' '}
            <span className="font-medium text-slate-200">Add to Compare</span> to compare
            up to three models side by side.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {comparisonMetrics.map(
              ({
                model,
                inputMultiplierVsCheapest,
                outputMultiplierVsCheapest,
                inputDeltaPer1M,
                outputDeltaPer1M,
                isCheapestInput,
                isCheapestOutput,
              }) => (
                <article
                  key={model.modelId}
                  className="flex flex-col justify-between rounded-2xl border border-indigo-400/20 bg-gradient-to-b from-slate-900/95 to-[#090f24] p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-medium text-indigo-300">
                          {model.providerDisplayName}
                        </span>
                        <h3 className="mt-0.5 text-lg font-bold text-white">
                          {model.displayName}
                        </h3>
                        <p className="font-mono text-xs break-all text-slate-400">
                          {model.modelId}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveFromCompare(model.modelId)}
                        aria-label={`Remove ${model.displayName} from comparison`}
                        className="rounded-lg border border-slate-800 bg-slate-900/70 p-1.5 text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Tier & Context Badges */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${QUALITY_TIER_BADGES[model.qualityTier]}`}
                        title="Provisional classification pending formal benchmark research"
                      >
                        {QUALITY_TIER_LABELS[model.qualityTier]}
                        {model.qualityTierProvisional ? ' (Provisional)' : ''}
                      </span>
                      <span className="rounded-full border border-slate-700/80 bg-slate-800/80 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                        {formatContextWindow(model.contextWindow)} context
                      </span>
                    </div>

                    {/* Calculated/Verified Pricing Comparison Box */}
                    <div className="mt-4 rounded-xl border border-indigo-500/20 bg-indigo-950/25 p-3.5">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <span className="text-[11px] font-medium text-slate-400">
                            Input / 1M tokens
                          </span>
                          <p className="mt-0.5 font-mono text-lg font-bold text-white">
                            {formatTokenRateUsd(model.inputPricePer1M)}
                          </p>
                          {comparedModels.length > 1 && (
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {isCheapestInput ? (
                                <span className="font-medium text-emerald-300">
                                  Lowest input rate
                                </span>
                              ) : (
                                <span>
                                  +{formatTokenRateUsd(inputDeltaPer1M)} (
                                  {inputMultiplierVsCheapest !== null
                                    ? `${inputMultiplierVsCheapest.toFixed(1)}x`
                                    : '—'}
                                  )
                                </span>
                              )}
                            </p>
                          )}
                        </div>

                        <div>
                          <span className="text-[11px] font-medium text-slate-400">
                            Output / 1M tokens
                          </span>
                          <p className="mt-0.5 font-mono text-lg font-bold text-white">
                            {formatTokenRateUsd(model.outputPricePer1M)}
                          </p>
                          {comparedModels.length > 1 && (
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {isCheapestOutput ? (
                                <span className="font-medium text-emerald-300">
                                  Lowest output rate
                                </span>
                              ) : (
                                <span>
                                  +{formatTokenRateUsd(outputDeltaPer1M)} (
                                  {outputMultiplierVsCheapest !== null
                                    ? `${outputMultiplierVsCheapest.toFixed(1)}x`
                                    : '—'}
                                  )
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs">
                        <span className="text-slate-400">Cached Input / 1M</span>
                        <span className="font-mono text-slate-200">
                          {model.cachedInputPricePer1M !== null
                            ? formatTokenRateUsd(model.cachedInputPricePer1M)
                            : 'Not listed / N/A'}
                        </span>
                      </div>
                    </div>

                    {model.notes && (
                      <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-slate-400">
                        <Info
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500"
                          aria-hidden="true"
                        />
                        <span>{model.notes}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                    <a
                      href={model.pricingSourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-indigo-300"
                    >
                      Source ({model.dateVerified})
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>

                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => onUseModelInCalculator(model)}
                      className="px-3 py-1.5 text-xs"
                    >
                      Add Workload Line
                    </Button>
                  </div>
                </article>
              )
            )}

            {Array.from({ length: emptySlotsCount }).map((_, idx) => (
              <div
                key={`empty-slot-${idx}`}
                className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-950/30 p-5 text-center"
              >
                <span className="rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1 text-xs font-medium text-slate-500">
                  Comparison Slot {comparedModels.length + idx + 1}
                </span>
                <p className="mt-2 max-w-[200px] text-xs text-slate-500">
                  Pick another provider and model above to compare rates side by side.
                </p>
              </div>
            ))}
          </div>

          {/* Price Difference Summary Table when 2+ models are compared */}
          {comparedModels.length >= 2 && (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/50">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">
                  Side-by-side unit price difference summary
                </caption>
                <thead className="border-b border-slate-800 bg-slate-900/70 text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Model</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      Input / 1M
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      Input Difference
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      Output / 1M
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      Output Difference
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      Context
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {comparisonMetrics.map(
                    ({
                      model,
                      inputDeltaPer1M,
                      outputDeltaPer1M,
                      inputMultiplierVsCheapest,
                      outputMultiplierVsCheapest,
                      isCheapestInput,
                      isCheapestOutput,
                    }) => (
                      <tr key={model.modelId} className="text-slate-200">
                        <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                          {model.displayName}
                        </td>
                        <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                          {formatTokenRateUsd(model.inputPricePer1M)}
                        </td>
                        <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                          {isCheapestInput ? (
                            <span className="text-emerald-300">Baseline (lowest)</span>
                          ) : (
                            <span className="text-slate-300">
                              +{formatTokenRateUsd(inputDeltaPer1M)} (
                              {inputMultiplierVsCheapest?.toFixed(1)}x)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                          {formatTokenRateUsd(model.outputPricePer1M)}
                        </td>
                        <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                          {isCheapestOutput ? (
                            <span className="text-emerald-300">Baseline (lowest)</span>
                          ) : (
                            <span className="text-slate-300">
                              +{formatTokenRateUsd(outputDeltaPer1M)} (
                              {outputMultiplierVsCheapest?.toFixed(1)}x)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono whitespace-nowrap text-slate-400">
                          {model.contextWindow.toLocaleString()}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
