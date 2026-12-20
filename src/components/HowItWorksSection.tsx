import { CheckCircle2, Cpu, Database, Layers, Scissors } from 'lucide-react';
import { HOW_IT_WORKS_STEPS, OPTIMIZATION_PILLARS } from '../data/landingContent';

const PILLAR_ICONS: Record<string, typeof Cpu> = {
  routing: Layers,
  caching: Database,
  compression: Scissors,
  batching: Cpu,
};

export function HowItWorksSection() {
  return (
    <>
      <section
        id="how-it-works"
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-widest text-indigo-400 uppercase">
            How Optimization Works
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            From raw prompt traffic to a predictable AI budget
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
            Most teams default every request to a single expensive flagship model.
            TokenWise gives you a systematic workflow to measure token usage and route
            workloads intelligently.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((step) => (
            <article
              key={step.stepNumber}
              className="flex flex-col rounded-2xl border border-slate-800/90 bg-[#0b1126]/75 p-6 transition-colors hover:border-indigo-400/40"
            >
              <span className="inline-flex w-fit rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-300">
                Step {step.stepNumber}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {step.description}
              </p>

              <ul className="mt-5 space-y-2.5 border-t border-slate-800/80 pt-4">
                {step.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-xs leading-relaxed text-slate-300"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section
        id="levers"
        className="border-t border-slate-800/70 bg-[#070b1e]/80 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-widest text-blue-400 uppercase">
              Core Cost Levers
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Four proven ways engineering teams cut token spend
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {OPTIMIZATION_PILLARS.map((pillar) => {
              const Icon = PILLAR_ICONS[pillar.id] ?? Layers;
              return (
                <article
                  key={pillar.id}
                  className="rounded-2xl border border-slate-800/90 bg-slate-900/45 p-6 transition-colors hover:border-blue-400/35"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/10 text-indigo-300">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                      {pillar.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    {pillar.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
