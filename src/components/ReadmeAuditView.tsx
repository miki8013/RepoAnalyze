import { useState } from 'react';
import { CheckCircle2, AlertCircle, Copy, Check } from 'lucide-react';
import type { ReadmeAudit } from '../types/github';
import { SafeMarkdownView } from './SafeMarkdownView';

interface ReadmeAuditViewProps {
  audit: ReadmeAudit;
  readmeRaw: string | null;
}

type ReadmeTab = 'checklist' | 'preview' | 'template';

export function ReadmeAuditView({ audit, readmeRaw }: ReadmeAuditViewProps) {
  const [tab, setTab] = useState<ReadmeTab>('checklist');
  const [copied, setCopied] = useState(false);

  const handleCopySnippet = async () => {
    if (!audit.missingSnippet) return;
    try {
      await navigator.clipboard.writeText(audit.missingSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">README quality rubric</p>
            <div className="flex items-baseline gap-3 mt-1">
              <span className="font-mono text-3xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                {audit.score}/100
              </span>
              <span className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                {audit.wordCount.toLocaleString()} words · {audit.headingCount} headings · {audit.codeBlockCount} code blocks
              </span>
            </div>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
            role="tablist"
            aria-label="README audit views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'checklist'}
              onClick={() => setTab('checklist')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'checklist'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Audit checklist
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'preview'}
              onClick={() => setTab('preview')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'preview'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              README preview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'template'}
              onClick={() => setTab('template')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'template'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Missing sections
            </button>
          </div>
        </div>

        <div className="mt-4 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              audit.score >= 80
                ? 'bg-emerald-600 dark:bg-emerald-500'
                : audit.score >= 55
                ? 'bg-indigo-600 dark:bg-indigo-500'
                : 'bg-amber-500'
            }`}
            style={{ width: `${audit.score}%` }}
          />
        </div>
      </div>

      {tab === 'checklist' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {audit.checks.map((check) => (
            <div key={check.id} className="p-5 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                {check.passed ? (
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"
                    aria-label="Passed"
                  />
                ) : (
                  <AlertCircle
                    className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0"
                    aria-label="Needs work"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {check.label}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {check.detail}
                  </p>
                  {!check.passed && (
                    <p className="text-xs text-amber-800 dark:text-amber-300 mt-1.5">
                      Suggestion: {check.suggestion}
                    </p>
                  )}
                </div>
              </div>
              <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums shrink-0 pt-0.5">
                {check.points}/{check.maxPoints}
              </span>
            </div>
          ))}
        </section>
      )}

      {tab === 'preview' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          {readmeRaw ? (
            <SafeMarkdownView markdown={readmeRaw} />
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No README.md was found in this repository root.
            </p>
          )}
        </section>
      )}

      {tab === 'template' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          {audit.missingSnippet ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Suggested Markdown additions
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Copy this starter snippet to fill in the checks that are currently missing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy snippet
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto">
                <code>{audit.missingSnippet}</code>
              </pre>
            </>
          ) : (
            <div className="py-6 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                All core README sections detected
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                This repository covers structure, setup, usage, visuals, licensing, and depth.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
