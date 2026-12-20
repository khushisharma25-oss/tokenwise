import { useState } from 'react';
import { ArrowRight, Cpu, Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NAV_ITEMS } from '../data/landingContent';
import { Button } from './Button';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060919]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="group flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          aria-label="TokenWise home"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/30 transition-transform group-hover:scale-105">
            <Cpu className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight text-white">TokenWise</span>
            <span className="hidden rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300 sm:inline-block">
              LLM Cost Optimizer
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) =>
            item.isAnchor ? (
              <a
                key={item.label}
                href={item.to}
                className="rounded-md text-sm font-medium text-slate-300 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label}
                to={item.to}
                className="rounded-md text-sm font-medium text-slate-300 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="hidden md:flex">
          <Button to="/analyze" size="md">
            Analyze My AI Costs
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-slate-300 hover:border-slate-700 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 md:hidden"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-menu"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-menu"
          className="border-t border-slate-800/80 bg-[#080d22] px-4 py-4 md:hidden"
        >
          <nav className="flex flex-col gap-3" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) =>
              item.isAnchor ? (
                <a
                  key={item.label}
                  href={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800/60 hover:text-white"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800/60 hover:text-white"
                >
                  {item.label}
                </Link>
              )
            )}
            <Button
              to="/analyze"
              size="md"
              className="mt-2 w-full"
              onClick={() => setMobileOpen(false)}
            >
              Analyze My AI Costs
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </nav>
        </div>
      )}
    </header>
  );
}
