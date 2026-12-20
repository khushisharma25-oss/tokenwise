import { useMemo } from 'react';
import { Calculator, Plus, RotateCcw } from 'lucide-react';
import { formatInteger, formatUsd } from '../utils/costCalculator';
import {
  createEditableWorkloadLine,
  evaluateAllWorkloadLines,
  getDefaultWorkloadLines,
  getNextNumberedWorkloadName,
  getUniqueWorkloadName,
  type EditableWorkloadLine,
} from '../utils/workloadHelpers';
import { Button } from './Button';
import { WorkloadLineCard } from './WorkloadLineCard';

interface MonthlyCostCalculatorProps {
  lines: EditableWorkloadLine[];
  onChangeLines: React.Dispatch<React.SetStateAction<EditableWorkloadLine[]>>;
}

export function MonthlyCostCalculator({
  lines,
  onChangeLines,
}: MonthlyCostCalculatorProps) {
  const { evaluated, summary, invalidLineCount } = useMemo(
    () => evaluateAllWorkloadLines(lines),
    [lines]
  );

  const handleUpdateLine = (id: string, patch: Partial<EditableWorkloadLine>) => {
    onChangeLines((prev) =>
      prev.map((line) => (line.id === id ? { ...line, ...patch } : line))
    );
  };

  const handleAddLine = () => {
    onChangeLines((prev) => [
      ...prev,
      createEditableWorkloadLine({
        name: getNextNumberedWorkloadName(prev),
      }),
    ]);
  };

  const handleDuplicateLine = (source: EditableWorkloadLine) => {
    onChangeLines((prev) => [
      ...prev,
      createEditableWorkloadLine({
        ...source,
        id: undefined,
        name: getUniqueWorkloadName(prev, `${source.name || 'Workload'} (Copy)`),
      }),
    ]);
  };

  const handleRemoveLine = (id: string) => {
    onChangeLines((prev) => prev.filter((line) => line.id !== id));
  };

  const handleResetDefaults = () => {
    onChangeLines(getDefaultWorkloadLines());
  };

  return (
    <section
      aria-labelledby="calculator-heading"
      className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0b1126]/85 p-5 shadow-xl sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-400 uppercase">
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Monthly Cost Calculator</span>
          </div>
          <h2
            id="calculator-heading"
            className="mt-1 text-xl font-bold tracking-tight text-white"
          >
            Calculate monthly &amp; annual spend across workload lines
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Add one or more API endpoints or background pipelines. All values persist
            automatically in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={handleResetDefaults}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset Defaults
          </Button>
          <Button type="button" onClick={handleAddLine}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Workload Line
          </Button>
        </div>
      </div>

      {/* Combined Calculated Summary Banner (visually distinct results zone) */}
      <div
        aria-live="polite"
        className="mt-5 rounded-2xl border border-indigo-400/25 bg-gradient-to-r from-indigo-950/60 via-[#0e1635] to-blue-950/50 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wider text-indigo-300 uppercase">
            Combined Portfolio Cost ({summary.lineCount} active{' '}
            {summary.lineCount === 1 ? 'line' : 'lines'})
          </span>
          {invalidLineCount > 0 && (
            <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-200">
              {invalidLineCount} {invalidLineCount === 1 ? 'line' : 'lines'} excluded due
              to invalid input
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
            <span className="text-xs text-slate-400">Monthly Input Volume</span>
            <p className="mt-1 font-mono text-base font-bold text-white">
              {formatInteger(summary.totalMonthlyInputTokens)}
            </p>
            <p className="mt-0.5 font-mono text-xs text-indigo-300">
              {formatUsd(summary.totalMonthlyInputCost)}/mo
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
            <span className="text-xs text-slate-400">Monthly Output Volume</span>
            <p className="mt-1 font-mono text-base font-bold text-white">
              {formatInteger(summary.totalMonthlyOutputTokens)}
            </p>
            <p className="mt-0.5 font-mono text-xs text-blue-300">
              {formatUsd(summary.totalMonthlyOutputCost)}/mo
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
            <span className="text-xs text-slate-400">Total Monthly Requests</span>
            <p className="mt-1 font-mono text-base font-bold text-white">
              {formatInteger(summary.totalMonthlyRequests)}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-400">
              {formatInteger(summary.totalMonthlyTokens)} total tok
            </p>
          </div>

          <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/15 p-3.5">
            <span className="text-xs font-medium text-indigo-200">
              Total Monthly Cost
            </span>
            <p className="mt-1 font-mono text-2xl font-extrabold text-white">
              {formatUsd(summary.totalMonthlyCost)}
            </p>
          </div>

          <div className="rounded-xl border border-blue-400/30 bg-blue-500/10 p-3.5 sm:col-span-2 lg:col-span-1">
            <span className="text-xs font-medium text-blue-200">
              Estimated Annual Cost
            </span>
            <p className="mt-1 font-mono text-2xl font-extrabold text-white">
              {formatUsd(summary.estimatedAnnualCost)}
            </p>
          </div>
        </div>
      </div>

      {/* Workload Lines List or Empty State */}
      {evaluated.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/35 px-6 py-12 text-center">
          <Calculator className="mx-auto h-8 w-8 text-blue-400/80" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-white">
            No workload lines configured
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Add a workload line to calculate monthly input/output token volumes and API
            costs, or load the default sample workloads.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={handleAddLine}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Workload Line
            </Button>
            <Button type="button" variant="secondary" onClick={handleResetDefaults}>
              Load Sample Workloads
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {evaluated.map((item, idx) => (
            <WorkloadLineCard
              key={item.editable.id}
              index={idx}
              evaluated={item}
              onUpdate={handleUpdateLine}
              onDuplicate={handleDuplicateLine}
              onRemove={handleRemoveLine}
            />
          ))}
        </div>
      )}
    </section>
  );
}
