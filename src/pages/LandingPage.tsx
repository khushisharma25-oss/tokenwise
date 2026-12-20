import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '../components/Button';
import { DashboardPreview } from '../components/DashboardPreview';
import { HowItWorksSection } from '../components/HowItWorksSection';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function LandingPage() {
  useDocumentTitle('TokenWise — Stop Overpaying for AI APIs');

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/70">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-24">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
              <span>AI API Cost Intelligence &amp; Routing</span>
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.1]">
              Stop Overpaying for AI APIs.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Compare LLM pricing structures side by side, inspect prompt token footprint,
              and design smarter model routing strategies so every request runs at the
              right capability tier.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button to="/analyze" size="lg">
                Analyze My AI Costs
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/60 px-6 py-3 text-sm font-semibold text-slate-200 transition-colors hover:border-indigo-400/50 hover:bg-slate-800/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:text-base"
              >
                See How It Works
              </a>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-blue-400" aria-hidden="true" />
                Client-side analysis — no API keys required
              </span>
              <span>Transparent per-1M token comparisons</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <DashboardPreview />
          </div>
        </div>
      </section>

      {/* How Optimization Works & Levers */}
      <HowItWorksSection />

      {/* Bottom CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-indigo-400/25 bg-gradient-to-br from-[#0e1633] via-[#0b1126] to-[#090d1f] p-8 sm:p-12">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Ready to audit your AI model spend?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Open the TokenWise workspace to prepare your workload parameters, inspect
              token efficiency, and plan cost-aware routing across providers.
            </p>
            <div className="mt-6">
              <Button to="/analyze" size="lg">
                Analyze My AI Costs
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
