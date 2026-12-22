import { CheckCircle2, AlertCircle } from 'lucide-react';
import type { PortfolioHealth, RepoHealthSignals } from '../types/github';

interface RepoHealthListProps {
  signals: RepoHealthSignals[];
  healthScore: number;
}

export function RepoHealthList({ signals, healthScore }: RepoHealthListProps) {
  const passedCount = signals.filter((s) => s.passed).length;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Health checklist
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {passedCount} of {signals.length} maintenance checks passed
          </p>
        </div>
        <span className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
          {healthScore}/100
        </span>
      </div>

      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {signals.map((s) => (
          <li key={s.id} className="py-2.5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              {s.passed ? (
                <CheckCircle2
                  className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"
                  aria-label="Passed"
                />
              ) : (
                <AlertCircle
                  className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0"
                  aria-label="Needs attention"
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{s.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{s.note}</p>
              </div>
            </div>
            <span className="font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 tabular-nums pt-0.5">
              {s.value}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PortfolioCoverageProps {
  health: PortfolioHealth;
}

export function PortfolioCoverage({ health }: PortfolioCoverageProps) {
  const rows = [
    { label: 'Descriptions written', pct: health.withDescriptionPct },
    { label: 'Open-source license set', pct: health.withLicensePct },
    { label: 'Topic tags assigned', pct: health.withTopicsPct },
    { label: 'Live demo or docs linked', pct: health.withHomepagePct },
  ];

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="mb-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Portfolio completeness
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          How consistently public repos explain, license, and link their work
        </p>
      </div>

      <div className="space-y-4">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="flex items-baseline justify-between gap-2 text-sm mb-1.5">
              <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
              <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                {row.pct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  row.pct >= 70
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : row.pct >= 40
                    ? 'bg-indigo-600 dark:bg-indigo-500'
                    : 'bg-amber-500'
                }`}
                style={{ width: `${row.pct}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-4 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400">Original repos</span>
          <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {health.originalRepos}
          </p>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400">Stale (&gt;1 year)</span>
          <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {health.staleOver1Year}
          </p>
        </div>
      </div>
    </section>
  );
}
