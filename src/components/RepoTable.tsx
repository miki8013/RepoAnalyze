import { useMemo, useState } from 'react';
import { ArrowUpDown, Search, ChevronRight } from 'lucide-react';
import type { RepoSummary } from '../types/github';
import { formatCompactNumber, formatRelativeDate, getLanguageColor } from '../utils/githubAnalysis';

interface RepoTableProps {
  repos: RepoSummary[];
  onSelectRepo: (fullName: string) => void;
  compact?: boolean;
}

type SortKey = 'stars' | 'forks' | 'openIssues' | 'pushedAt';

export function RepoTable({ repos, onSelectRepo, compact = false }: RepoTableProps) {
  const [query, setQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [hideForks, setHideForks] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('stars');
  const [sortDesc, setSortDesc] = useState(true);

  const languages = useMemo(() => {
    const set = new Set<string>();
    for (const r of repos) {
      if (r.language) set.add(r.language);
    }
    return Array.from(set).sort();
  }, [repos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return repos
      .filter((r) => {
        if (hideForks && r.fork) return false;
        if (languageFilter !== 'all' && r.language !== languageFilter) return false;
        if (q) {
          const hay = `${r.name} ${r.description ?? ''} ${r.topics.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortDesc ? -1 : 1;
        if (sortKey === 'pushedAt') {
          return (new Date(a.pushedAt).getTime() - new Date(b.pushedAt).getTime()) * dir;
        }
        return (a[sortKey] - b[sortKey]) * dir;
      });
  }, [repos, query, languageFilter, hideForks, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {compact ? 'Recently pushed repositories' : 'Repositories'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {compact
              ? 'Click any row to run a full repository health audit'
              : `${filtered.length} of ${repos.length} repositories shown · click any row to run a full health audit`}
          </p>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter repos..."
                aria-label="Filter repositories"
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              aria-label="Filter by language"
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer"
            >
              <option value="all">All languages</option>
              {languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={hideForks}
                onChange={(e) => setHideForks(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 accent-indigo-600"
              />
              Original only
            </label>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No repositories match those filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-5 font-medium">Repository</th>
                <th className="py-2.5 px-3 font-medium">Language</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('stars')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    Stars
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('forks')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    Forks
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('openIssues')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    Issues
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-5 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('pushedAt')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    Updated
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((repo) => (
                <tr
                  key={repo.id}
                  onClick={() => onSelectRepo(repo.fullName)}
                  className="hover:bg-slate-50/90 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
                >
                  <td className="py-3 px-5 max-w-md">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectRepo(repo.fullName);
                        }}
                        className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-400 truncate cursor-pointer text-left"
                      >
                        {repo.name}
                      </button>
                      {(repo.fork || repo.archived) && (
                        <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
                          {repo.archived ? 'archived' : 'fork'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {repo.description || 'No description provided'}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {repo.language ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: getLanguageColor(repo.language) }}
                          aria-hidden="true"
                        />
                        {repo.language}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                    {formatCompactNumber(repo.stars)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {formatCompactNumber(repo.forks)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {repo.openIssues}
                  </td>
                  <td className="py-3 px-5 text-right text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    <span className="inline-flex items-center gap-1.5 justify-end">
                      {formatRelativeDate(repo.pushedAt)}
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-indigo-500 transition-colors" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
