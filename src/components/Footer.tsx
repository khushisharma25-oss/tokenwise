import { Cpu } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-[#050816]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-blue-600 text-white">
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-bold tracking-tight text-white">TokenWise</span>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-slate-400">
            An LLM Cost Optimizer built to compare AI model pricing structures, inspect
            token efficiency, and plan smarter routing architectures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-400">
          <a href="/#how-it-works" className="transition-colors hover:text-slate-200">
            How It Works
          </a>
          <a href="/#levers" className="transition-colors hover:text-slate-200">
            Optimization Levers
          </a>
          <Link to="/analyze" className="transition-colors hover:text-slate-200">
            Cost Analyzer
          </Link>
          <span className="text-slate-600">|</span>
          <span className="text-slate-500">Client-Side Cost Modeling</span>
        </div>
      </div>
    </footer>
  );
}
