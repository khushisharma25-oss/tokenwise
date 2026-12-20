import { AlertCircle, AlertTriangle, Copy, Trash2 } from 'lucide-react';
import { LLM_PRICING_DATASET, PROVIDER_METADATA } from '../data/llmPricing';
import type { LLMProviderId } from '../types/pricing';
import { getModelsByProvider } from '../utils/comparatorHelpers';
import { formatInteger, formatTokenRateUsd, formatUsd } from '../utils/costCalculator';
import type {
  EditableWorkloadLine,
  EvaluatedWorkloadLine,
} from '../utils/workloadHelpers';

interface WorkloadLineCardProps {
  index: number;
  evaluated: EvaluatedWorkloadLine;
  onUpdate: (id: string, patch: Partial<EditableWorkloadLine>) => void;
  onDuplicate: (line: EditableWorkloadLine) => void;
  onRemove: (id: string) => void;
}

const PROVIDER_ENTRIES = Object.entries(PROVIDER_METADATA) as Array<
  [LLMProviderId, { displayName: string; officialPricingUrl: string }]
>;

export function WorkloadLineCard({
  index,
  evaluated,
  onUpdate,
  onDuplicate,
  onRemove,
}: WorkloadLineCardProps) {
  const { editable, model, errors, hasBlockingErrors, result } = evaluated;

  const providerModels = getModelsByProvider(LLM_PRICING_DATASET, editable.provider);

  const handleProviderChange = (nextProvider: LLMProviderId) => {
    const models = getModelsByProvider(LLM_PRICING_DATASET, nextProvider);
    onUpdate(editable.id, {
      provider: nextProvider,
      modelId: models[0]?.modelId ?? editable.modelId,
    });
  };

  const nameInputId = `wl-name-${editable.id}`;
  const providerSelectId = `wl-provider-${editable.id}`;
  const modelSelectId = `wl-model-${editable.id}`;
  const reqInputId = `wl-requests-${editable.id}`;
  const inTokensId = `wl-in-tokens-${editable.id}`;
  const outTokensId = `wl-out-tokens-${editable.id}`;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0b1126]/90 shadow-lg">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/50 px-5 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-indigo-400/30 bg-indigo-500/15 font-mono text-xs font-semibold text-indigo-300">
            {index + 1}
          </span>
          <label htmlFor={nameInputId} className="sr-only">
            Workload line {index + 1} name
          </label>
          <input
            id={nameInputId}
            type="text"
            value={editable.name}
            onChange={(e) => onUpdate(editable.id, { name: e.target.value })}
            placeholder={`Workload #${index + 1}`}
            className="w-full max-w-sm rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-white transition-colors hover:border-slate-700 focus:border-indigo-400 focus:bg-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-400 sm:inline-block">
            {formatTokenRateUsd(model.inputPricePer1M)} /{' '}
            {formatTokenRateUsd(model.outputPricePer1M)} per 1M
          </span>
          <button
            type="button"
            onClick={() => onDuplicate(editable)}
            aria-label={`Duplicate ${editable.name || `workload ${index + 1}`}`}
            title="Duplicate workload line"
            className="rounded-lg border border-slate-800 bg-slate-900/70 p-1.5 text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(editable.id)}
            aria-label={`Remove ${editable.name || `workload ${index + 1}`}`}
            title="Remove workload line"
            className="rounded-lg border border-slate-800 bg-slate-900/70 p-1.5 text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Split Layout: Inputs vs Calculated Outputs */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Input Zone */}
        <div className="border-b border-slate-800/80 bg-slate-950/45 p-5 lg:col-span-7 lg:border-r lg:border-b-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Workload Inputs
            </span>
            <span className="max-w-full truncate font-mono text-[11px] text-slate-500">
              {model.modelId}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="min-w-0">
              <label
                htmlFor={providerSelectId}
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Provider
              </label>
              <select
                id={providerSelectId}
                value={editable.provider}
                onChange={(e) => handleProviderChange(e.target.value as LLMProviderId)}
                className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
              >
                {PROVIDER_ENTRIES.map(([id, meta]) => (
                  <option key={id} value={id}>
                    {meta.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor={modelSelectId}
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Model
              </label>
              <select
                id={modelSelectId}
                value={model.modelId}
                onChange={(e) => onUpdate(editable.id, { modelId: e.target.value })}
                className="w-full max-w-full min-w-0 truncate rounded-xl border border-slate-700/90 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
              >
                {providerModels.map((item) => (
                  <option key={item.modelId} value={item.modelId}>
                    {item.displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label
                htmlFor={reqInputId}
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Monthly Requests
              </label>
              <input
                id={reqInputId}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={editable.monthlyRequestsRaw}
                aria-invalid={Boolean(errors.monthlyRequests)}
                aria-describedby={
                  errors.monthlyRequests ? `${reqInputId}-err` : undefined
                }
                onChange={(e) =>
                  onUpdate(editable.id, { monthlyRequestsRaw: e.target.value })
                }
                className={`w-full rounded-xl border bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:outline-none focus-visible:ring-2 ${
                  errors.monthlyRequests
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {errors.monthlyRequests && (
                <p
                  id={`${reqInputId}-err`}
                  role="alert"
                  className="mt-1 flex items-center gap-1 text-[11px] text-rose-300"
                >
                  <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {errors.monthlyRequests}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={inTokensId}
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Avg Input Tokens / Req
              </label>
              <input
                id={inTokensId}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={editable.avgInputTokensRaw}
                aria-invalid={Boolean(errors.avgInputTokens)}
                aria-describedby={errors.avgInputTokens ? `${inTokensId}-err` : undefined}
                onChange={(e) =>
                  onUpdate(editable.id, { avgInputTokensRaw: e.target.value })
                }
                className={`w-full rounded-xl border bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:outline-none focus-visible:ring-2 ${
                  errors.avgInputTokens
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {errors.avgInputTokens && (
                <p
                  id={`${inTokensId}-err`}
                  role="alert"
                  className="mt-1 flex items-center gap-1 text-[11px] text-rose-300"
                >
                  <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {errors.avgInputTokens}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={outTokensId}
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Avg Output Tokens / Req
              </label>
              <input
                id={outTokensId}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={editable.avgOutputTokensRaw}
                aria-invalid={Boolean(errors.avgOutputTokens)}
                aria-describedby={
                  errors.avgOutputTokens ? `${outTokensId}-err` : undefined
                }
                onChange={(e) =>
                  onUpdate(editable.id, { avgOutputTokensRaw: e.target.value })
                }
                className={`w-full rounded-xl border bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:outline-none focus-visible:ring-2 ${
                  errors.avgOutputTokens
                    ? 'border-rose-500/70 focus-visible:ring-rose-500/40'
                    : 'border-slate-700/90 focus:border-indigo-400 focus-visible:ring-indigo-400/50'
                }`}
              />
              {errors.avgOutputTokens && (
                <p
                  id={`${outTokensId}-err`}
                  role="alert"
                  className="mt-1 flex items-center gap-1 text-[11px] text-rose-300"
                >
                  <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {errors.avgOutputTokens}
                </p>
              )}
            </div>
          </div>

          {errors.contextWarning && (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <span>{errors.contextWarning}</span>
            </div>
          )}
        </div>

        {/* Calculated Result Zone (visually distinct from input zone) */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-indigo-950/45 via-[#0d1533] to-blue-950/30 p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
              Calculated Monthly Breakdown
            </span>
            {hasBlockingErrors && (
              <span className="rounded-full border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-300">
                Invalid input
              </span>
            )}
          </div>

          {result ? (
            <>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-indigo-400/15 bg-slate-950/45 p-3">
                  <span className="text-[11px] text-slate-400">Monthly Input Volume</span>
                  <p className="mt-1 font-mono text-sm font-semibold break-words text-slate-100">
                    {formatInteger(result.monthlyInputTokens)} tok
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-indigo-300">
                    {formatUsd(result.monthlyInputCost)}
                  </p>
                </div>

                <div className="min-w-0 rounded-xl border border-indigo-400/15 bg-slate-950/45 p-3">
                  <span className="text-[11px] text-slate-400">
                    Monthly Output Volume
                  </span>
                  <p className="mt-1 font-mono text-sm font-semibold break-words text-slate-100">
                    {formatInteger(result.monthlyOutputTokens)} tok
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-blue-300">
                    {formatUsd(result.monthlyOutputCost)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-4 py-3">
                <div>
                  <span className="text-xs font-medium text-indigo-200">
                    Total Monthly Cost
                  </span>
                  <p className="mt-0.5 font-mono text-2xl font-extrabold text-white">
                    {formatUsd(result.monthlyTotalCost)}
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-[11px] text-slate-400">Est. Annual Cost</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-200">
                    {formatUsd(result.estimatedAnnualCost)}/yr
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div className="my-auto rounded-xl border border-rose-500/25 bg-rose-950/20 p-4 text-xs text-rose-200">
              Fix the highlighted numeric inputs to compute this workload line&apos;s
              monthly token volume and cost.
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
