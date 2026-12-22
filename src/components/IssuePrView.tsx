import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ExternalLink } from 'lucide-react';
import type { IssuePrSummary } from '../types/github';
import { formatDurationHours, formatRelativeDate, sanitizeExternalUrl } from '../utils/githubAnalysis';

interface IssuePrViewProps {
  summary: IssuePrSummary;
  isDark: boolean;
}

type KindFilter = 'all' | 'issues' | 'prs';
type StateFilter = 'all' | 'open' | 'closed';

export function IssuePrView({ summary, isDark }: IssuePrViewProps) {
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [chartMode, setChartMode] = useState<'issues' | 'prs'>('issues');

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';

  const filteredItems = useMemo(() => {
    return summary.recentItems.filter((item) => {
      if (kindFilter === 'issues' && item.isPr) return false;
      if (kindFilter === 'prs' && !item.isPr) return false;
      if (stateFilter === 'open' && item.state !== 'open') return false;
      if (stateFilter === 'closed' && item.state !== 'closed') return false;
      return true;
    });
  }, [summary.recentItems, kindFilter, stateFilter]);

  const metrics = [
    { label: 'Open issues', value: String(summary.openIssues), sub: 'in latest 100 items' },
    { label: 'Closed issues', value: String(summary.closedIssues), sub: `median ${formatDurationHours(summary.medianIssueCloseHours)}` },
    { label: 'Open PRs', value: String(summary.openPrs), sub: 'awaiting review or merge' },
    { label: 'Closed / merged PRs', value: String(summary.closedPrs), sub: `median ${formatDurationHours(summary.medianPrCloseHours)}` },
    { label: 'Stale open (>30d)', value: String(summary.staleOpenCount), sub: 'older than 30 days' },
  ];

  const activeBuckets = useMemo(() => {
    const nonEmptyWeeks = summary.buckets.filter(
      (b) => b.issuesOpened + b.issuesClosed + b.prsOpened + b.prsClosed > 0
    ).length;

    if (nonEmptyWeeks >= 3 || summary.recentItems.length === 0) {
      return { data: summary.buckets, label: '8-week opened vs. closed trend', subtitle: 'Grouped from the 100 most recently created issues and pull requests' };
    }

    // High-velocity repos pack 100 recent items inside 1–2 weeks: switch to daily view for clarity
    const dayMap = new Map<string, { period: string; sortTs: number; issuesOpened: number; issuesClosed: number; prsOpened: number; prsClosed: number }>();
    const timestamps = summary.recentItems.flatMap((i) => [
      new Date(i.createdAt).getTime(),
      ...(i.closedAt ? [new Date(i.closedAt).getTime()] : []),
    ]).filter(Number.isFinite);
    const maxTs = timestamps.length > 0 ? Math.max(...timestamps) : Date.now();
    const dayMs = 24 * 36e5;
    for (let i = 6; i >= 0; i--) {
      const d = new Date(maxTs - i * dayMs);
      const key = d.toISOString().slice(0, 10);
      dayMap.set(key, {
        period: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        sortTs: d.getTime(),
        issuesOpened: 0,
        issuesClosed: 0,
        prsOpened: 0,
        prsClosed: 0,
      });
    }
    for (const item of summary.recentItems) {
      const openKey = item.createdAt.slice(0, 10);
      const openBucket = dayMap.get(openKey);
      if (openBucket) {
        if (item.isPr) openBucket.prsOpened += 1;
        else openBucket.issuesOpened += 1;
      }
      if (item.closedAt) {
        const closeKey = item.closedAt.slice(0, 10);
        const closeBucket = dayMap.get(closeKey);
        if (closeBucket) {
          if (item.isPr) closeBucket.prsClosed += 1;
          else closeBucket.issuesClosed += 1;
        }
      }
    }
    return {
      data: Array.from(dayMap.values()).sort((a, b) => a.sortTs - b.sortTs),
      label: '7-day opened vs. closed trend',
      subtitle: 'High-activity repo detected — showing daily breakdown of latest items',
    };
  }, [summary.buckets, summary.recentItems]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{m.label}</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
              {m.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{m.sub}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {activeBuckets.label}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {activeBuckets.subtitle}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
            role="group"
            aria-label="Chart series filter"
          >
            <button
              type="button"
              onClick={() => setChartMode('issues')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'issues'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Issues
            </button>
            <button
              type="button"
              onClick={() => setChartMode('prs')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'prs'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Pull requests
            </button>
          </div>
        </div>

        <div className="h-64 w-full" data-testid="issue-pr-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={activeBuckets.data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
              <XAxis
                dataKey="period"
                tick={{ fontSize: 11, fill: axisColor }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: axisColor }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)' }}
                contentStyle={{
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              {chartMode === 'issues' ? (
                <>
                  <Bar
                    dataKey="issuesOpened"
                    name="Issues opened"
                    fill={isDark ? '#818CF8' : '#4F46E5'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="issuesClosed"
                    name="Issues closed"
                    fill={isDark ? '#34D399' : '#15803D'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                </>
              ) : (
                <>
                  <Bar
                    dataKey="prsOpened"
                    name="PRs opened"
                    fill={isDark ? '#818CF8' : '#4F46E5'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="prsClosed"
                    name="PRs closed/merged"
                    fill={isDark ? '#34D399' : '#15803D'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                </>
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent items
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Showing {filteredItems.length} of {summary.recentItems.length} latest items
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['all', 'issues', 'prs'] as KindFilter[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setKindFilter(kind)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    kindFilter === kind
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {kind === 'all' ? 'All' : kind === 'issues' ? 'Issues' : 'PRs'}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['all', 'open', 'closed'] as StateFilter[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStateFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stateFilter === st
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {st === 'all' ? 'Any state' : st === 'open' ? 'Open' : 'Closed'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No items match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Item</th>
                  <th className="py-2.5 px-3 font-medium">Type</th>
                  <th className="py-2.5 px-3 font-medium">State</th>
                  <th className="py-2.5 px-3 font-medium text-right">Comments</th>
                  <th className="py-2.5 px-5 font-medium text-right">Opened</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.htmlUrl);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-5 max-w-md">
                        <div className="flex items-start gap-2 min-w-0">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-700 dark:hover:text-indigo-400 inline-flex items-center gap-1.5 group truncate"
                            >
                              <span className="truncate">{item.title}</span>
                              <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-70 shrink-0" />
                            </a>
                          ) : (
                            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {item.title}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          #{item.number} · {item.author}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.isPr ? 'Pull request' : 'Issue'}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            item.state === 'open'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : item.merged
                              ? 'text-indigo-700 dark:text-indigo-400 font-medium'
                              : 'text-slate-600 dark:text-slate-400 font-medium'
                          }
                        >
                          {item.merged ? 'Merged' : item.state === 'open' ? 'Open' : 'Closed'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {item.comments}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatRelativeDate(item.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
