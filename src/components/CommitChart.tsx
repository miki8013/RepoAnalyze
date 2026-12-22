import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { WeeklyActivityPoint } from '../types/github';

interface CommitChartProps {
  data: WeeklyActivityPoint[];
  title: string;
  subtitle: string;
  isDark: boolean;
}

export function CommitChart({ data, title, subtitle, isDark }: CommitChartProps) {
  const totalCommits = data.reduce((sum, pt) => sum + pt.commits, 0);
  const peak = data.reduce((max, pt) => Math.max(max, pt.commits), 0);
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const strokeColor = isDark ? '#818CF8' : '#4F46E5';

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          <span>
            Total <strong className="font-mono font-medium text-slate-900 dark:text-slate-100">{totalCommits.toLocaleString()}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span>
            Peak <strong className="font-mono font-medium text-slate-900 dark:text-slate-100">{peak.toLocaleString()}</strong>/wk
          </span>
        </div>
      </div>

      {totalCommits === 0 ? (
        <div className="h-56 flex items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
          No commit activity recorded in this window.
        </div>
      ) : (
        <div className="h-56 w-full" data-testid="commit-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="commitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={isDark ? 0.35 : 0.2} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
              <XAxis
                dataKey="weekLabel"
                tick={{ fontSize: 11, fill: axisColor }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fontSize: 11, fill: axisColor }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ stroke: strokeColor, strokeWidth: 1, strokeDasharray: '4 4' }}
                contentStyle={{
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                }}
                formatter={(value) => [`${Number(value ?? 0).toLocaleString()} commits`, 'Activity']}
              />
              <Area
                type="monotone"
                dataKey="commits"
                stroke={strokeColor}
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#commitAreaGrad)"
                activeDot={{ r: 4, fill: strokeColor, strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
