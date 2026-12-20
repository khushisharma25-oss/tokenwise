import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { fetchSharedReport, type SharedReportData } from '../services/reportService';

function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value < 100 ? 2 : 0,
    maximumFractionDigits: value < 100 ? 2 : 0,
  }).format(value);
}

export function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<SharedReportData | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' ? window.location.href : `/report/${id ?? ''}`;
  const ogImageUrl =
    typeof window !== 'undefined' && id
      ? `${window.location.origin}/api/og?id=${encodeURIComponent(id)}`
      : undefined;

  useDocumentMeta({
    title: report
      ? `${report.title} — Save ${formatUsd(report.estimatedMonthlySavingsUsd)}/mo | TokenWise`
      : 'Shared LLM Cost Report | TokenWise',
    description: report
      ? `Projected ${report.savingsPercent}% monthly LLM cost reduction (${formatUsd(report.estimatedMonthlySavingsUsd)}/mo savings) across ${report.workloadLines.length} workload(s).`
      : 'View a public TokenWise LLM cost optimization and model routing report.',
    image: ogImageUrl,
    url: shareUrl,
  });

  useEffect(() => {
    let active = true;

    async function load() {
      if (!id) {
        setError('Missing report ID.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetchSharedReport(id);
        if (!active) return;
        if (!res.report) {
          setError('Report data is unavailable.');
        } else {
          setReport(res.report);
          setCreatedAt(res.createdAt ?? null);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load report.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-4xl flex-col items-center justify-center px-4 py-16 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" aria-hidden="true" />
        <p className="mt-4 text-sm text-slate-400">Loading shared cost report...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-white">Report Unavailable</h1>
          <p className="mt-2 text-sm text-slate-300">
            {error ?? 'This report could not be found or the link is invalid.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/analyze"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Run Your Own Analysis
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-600"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/analyze"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-indigo-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Open Cost Analyzer
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {report.title}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Public snapshot
            {createdAt ? ` · Generated ${new Date(createdAt).toLocaleDateString()}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-500/40 bg-indigo-600/20 px-4 py-2.5 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-600/30"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Copied Shareable Link
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copy Shareable Link
            </>
          )}
        </button>
      </div>

      {/* Summary KPI cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Current Monthly Spend
          </p>
          <p className="mt-2 text-2xl font-bold text-white">
            {formatUsd(report.totalMonthlyCostUsd)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Optimized Monthly Spend
          </p>
          <p className="mt-2 text-2xl font-bold text-indigo-300">
            {formatUsd(report.optimizedMonthlyCostUsd)}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-300">
              Estimated Savings
            </p>
            <TrendingDown className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-400">
            {formatUsd(report.estimatedMonthlySavingsUsd)}/mo
            <span className="ml-2 text-sm font-semibold text-emerald-300">
              ({report.savingsPercent}%)
            </span>
          </p>
        </div>
      </div>

      {/* Recommendations */}
      {report.recommendations.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-white">Model Recommendations</h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {report.recommendations.map((rec, idx) => (
              <div
                key={`${rec.modelName}-${idx}`}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{rec.modelName}</span>
                  {rec.provider && (
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
                      {rec.provider}
                    </span>
                  )}
                </div>
                {rec.reason && (
                  <p className="mt-1.5 text-xs text-slate-400">{rec.reason}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workload Breakdown */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-bold text-white">Workload Volumes &amp; Costs</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="pb-3 pr-4">Workload</th>
                <th className="pb-3 pr-4">Model</th>
                <th className="pb-3 pr-4 text-right">Requests/Day</th>
                <th className="pb-3 pr-4 text-right">Avg Tokens (In/Out)</th>
                <th className="pb-3 text-right">Monthly Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {report.workloadLines.map((line, idx) => (
                <tr key={line.id ?? idx} className="text-slate-200">
                  <td className="py-3 pr-4 font-medium text-white">{line.label}</td>
                  <td className="py-3 pr-4 text-slate-300">{line.modelName}</td>
                  <td className="py-3 pr-4 text-right font-mono text-xs">
                    {line.requestsPerDay.toLocaleString()}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs">
                    {line.avgInputTokens.toLocaleString()} /{' '}
                    {line.avgOutputTokens.toLocaleString()}
                  </td>
                  <td className="py-3 text-right font-mono font-semibold text-white">
                    {formatUsd(line.monthlyCostUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 text-xs text-slate-400">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
        <span>
          Privacy notice: Public reports only include anonymized workload metrics and cost
          estimates. Email addresses and company names are never stored or exposed here.
        </span>
      </div>
    </div>
  );
}
