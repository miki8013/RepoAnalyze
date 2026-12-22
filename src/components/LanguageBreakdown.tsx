import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import type { LanguageSlice } from '../types/github';

interface LanguageBreakdownProps {
  languages: LanguageSlice[];
  subtitle: string;
  isDark: boolean;
}

export function LanguageBreakdown({ languages, subtitle, isDark }: LanguageBreakdownProps) {
  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
      <div className="mb-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Language breakdown
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
      </div>

      {languages.length === 0 ? (
        <div className="flex-1 min-h-[180px] flex items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
          No language metadata reported.
        </div>
      ) : (
        <div className="flex flex-col gap-4 flex-1">
          {/* Proportional bar */}
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
            role="img"
            aria-label={`Languages: ${languages.map((l) => `${l.name} ${l.percentage}%`).join(', ')}`}
          >
            {languages.map((lang) => (
              <div
                key={lang.name}
                style={{ width: `${Math.max(lang.percentage, 1)}%`, backgroundColor: lang.color }}
                title={`${lang.name}: ${lang.percentage}%`}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={languages}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {languages.map((lang) => (
                      <Cell key={lang.name} fill={lang.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#334155' : '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    }}
                    formatter={(_val, _name, item) => {
                      const pct = item?.payload?.percentage ?? 0;
                      return [`${pct}%`, item?.payload?.name ?? ''];
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5">
              {languages.map((lang) => (
                <div
                  key={lang.name}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: lang.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-slate-700 dark:text-slate-300">{lang.name}</span>
                  </div>
                  <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {lang.percentage.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
