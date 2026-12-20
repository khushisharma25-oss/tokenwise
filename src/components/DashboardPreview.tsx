import { Activity, Layers, SlidersHorizontal, Sparkles } from 'lucide-react';
import { PREVIEW_LEVERS } from '../data/landingContent';

/**
 * Structural preview of the TokenWise optimization workspace.
 * Displays placeholder telemetry slots rather than fabricated cost metrics.
 */
export function DashboardPreview() {
  return (
    <div
      className="relative rounded-2xl border border-indigo-400/20 bg-[#0b1126]/90 p-4 shadow-2xl shadow-indigo-950/50 backdrop-blur-md sm:p-5"
      aria-label="TokenWise AI cost optimization dashboard preview"
    >
      <div
        className="pointer-events-none absolute -inset-px -z-10 rounded-2xl bg-gradient-to-br from-indigo-500/20 via-blue-500/10 to-transparent blur-sm"
        aria-hidden="true"
      />

      {/* Window Chrome */}
      <div className="flex items-center justify-between border-b border-slate-800/90 pb-3">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" aria-hidden="true" />
          <span className="ml-2 font-mono text-xs text-slate-400">
            tokenwise / workspace-preview
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-300">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Awaiting Workload
        </span>
      </div>

      {/* Telemetry Slots */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Input / Output Mix</span>
            <Activity className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-semibold text-slate-200">-- / --</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Tokens per request</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Target Model Tier</span>
            <Layers className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-semibold text-slate-200">
            Unassigned
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Flagship vs. Fast route</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Estimated Spend</span>
            <SlidersHorizontal
              className="h-3.5 w-3.5 text-purple-400"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-mono text-lg font-semibold text-slate-200">--</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Calculated from your input</p>
        </div>
      </div>

      {/* Optimization Pipeline Structure */}
      <div className="mt-4 rounded-xl border border-slate-800/90 bg-slate-950/60 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            Optimization Pipeline Modules
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            3 checks configured
          </span>
        </div>

        <ul className="space-y-2">
          {PREVIEW_LEVERS.map((lever) => (
            <li
              key={lever.id}
              className="flex items-center justify-between rounded-lg border border-slate-800/70 bg-slate-900/50 px-3 py-2 text-xs"
            >
              <span className="font-medium text-slate-300">{lever.label}</span>
              <span className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                {lever.status}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
