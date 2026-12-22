import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { AnalysisPayload, SavedLookup } from './types/github';
import {
  buildMarkdownReport,
  formatCompactNumber,
  formatDurationHours,
  formatRelativeDate,
  parseGitHubTarget,
  sanitizeExternalUrl,
} from './utils/githubAnalysis';
import { CommitChart } from './components/CommitChart';
import { LanguageBreakdown } from './components/LanguageBreakdown';
import { PortfolioCoverage, RepoHealthList } from './components/HealthSignalsList';
import { IssuePrView } from './components/IssuePrView';
import { ReadmeAuditView } from './components/ReadmeAuditView';
import { RepoTable } from './components/RepoTable';
import { LoadingSkeleton } from './components/LoadingSkeleton';

type ActiveSection = 'overview' | 'repos' | 'issues' | 'readme';

const STORAGE_RECENT_KEY = 'repopulse_recent_v1';
const STORAGE_THEME_KEY = 'repopulse_theme_v1';
const DEFAULT_TARGET = 'vitejs/vite';
const QUICK_EXAMPLES = ['vitejs/vite', 'facebook/react', 'sindresorhus', 'miki8013'];

function loadRecentLookups(): SavedLookup[] {
  try {
    const raw = localStorage.getItem(STORAGE_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentLookups(items: SavedLookup[]): void {
  try {
    localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // ignore storage errors
  }
}

function AvatarBadge({ src, label }: { src: string; label: string }) {
  const [failed, setFailed] = useState(false);
  const initial = (label.trim()[0] ?? 'G').toUpperCase();

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center font-display text-lg font-bold shrink-0"
        aria-hidden="true"
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${label} avatar`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
    />
  );
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return false;
  });

  const [inputValue, setInputValue] = useState(DEFAULT_TARGET);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<AnalysisPayload | null>(null);
  const [activeSection, setActiveSection] = useState<ActiveSection>('overview');
  const [recent, setRecent] = useState<SavedLookup[]>(() => loadRecentLookups());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  const recordRecent = useCallback((data: AnalysisPayload) => {
    const entry: SavedLookup =
      data.mode === 'repo'
        ? {
            key: data.repo.fullName.toLowerCase(),
            mode: 'repo',
            label: data.repo.fullName,
            subtitle: `${formatCompactNumber(data.repo.stars)} stars`,
            visitedAt: new Date().toISOString(),
          }
        : {
            key: data.profile.login.toLowerCase(),
            mode: 'user',
            label: data.profile.login,
            subtitle: `${data.profile.publicRepos} repos`,
            visitedAt: new Date().toISOString(),
          };

    setRecent((prev) => {
      const next = [entry, ...prev.filter((item) => item.key !== entry.key)].slice(0, 8);
      saveRecentLookups(next);
      return next;
    });
  }, []);

  const analyzeTarget = useCallback(
    async (raw: string, options?: { refresh?: boolean; preserveSection?: boolean }) => {
      const parsed = parseGitHubTarget(raw);
      if (!parsed.valid) {
        setValidationError(parsed.error);
        return;
      }

      setValidationError(null);
      setFetchError(null);
      setLoading(true);
      setMobileNavOpen(false);
      setInputValue(parsed.mode === 'repo' ? `${parsed.owner}/${parsed.repo}` : parsed.owner);

      const reqId = ++requestIdRef.current;
      const endpoint =
        parsed.mode === 'repo'
          ? `/api/github/repo/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`
          : `/api/github/user/${encodeURIComponent(parsed.owner)}`;

      const url = options?.refresh ? `${endpoint}?refresh=1` : endpoint;

      try {
        const res = await fetch(url);
        const body = await res.json();

        if (reqId !== requestIdRef.current) return;

        if (!res.ok) {
          setFetchError(body?.error || 'Could not load data from GitHub.');
          setLoading(false);
          return;
        }

        const data = body as AnalysisPayload;
        setPayload(data);
        recordRecent(data);

        if (!options?.preserveSection) {
          setActiveSection('overview');
        } else if (data.mode === 'user' && (activeSection === 'issues' || activeSection === 'readme')) {
          setActiveSection('overview');
        } else if (data.mode === 'repo' && activeSection === 'repos') {
          setActiveSection('overview');
        }
      } catch {
        if (reqId !== requestIdRef.current) return;
        setFetchError('Unable to reach the analyzer server. Please try again.');
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [activeSection, recordRecent]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = params.get('target') || DEFAULT_TARGET;
    void analyzeTarget(initial);
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void analyzeTarget(inputValue);
  };

  const handleCopyMarkdown = async () => {
    if (!payload) return;
    const md = buildMarkdownReport(payload);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      setCopiedMd(false);
    }
  };

  const handleExportJson = () => {
    if (!payload) return;
    const filename =
      payload.mode === 'repo'
        ? `${payload.repo.fullName.replace('/', '-')}-report.json`
        : `${payload.profile.login}-portfolio-report.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const navItems = useMemo(() => {
    if (payload?.mode === 'user') {
      return [
        { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
        { id: 'repos' as const, label: 'Repositories', icon: FolderGit2 },
      ];
    }
    return [
      { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
      { id: 'issues' as const, label: 'Issues & PRs', icon: GitPullRequest },
      { id: 'readme' as const, label: 'README audit', icon: FileText },
    ];
  }, [payload?.mode]);

  const currentLabel =
    payload?.mode === 'repo'
      ? payload.repo.fullName
      : payload?.mode === 'user'
      ? payload.profile.login
      : 'Analyzer';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            void analyzeTarget(DEFAULT_TARGET);
          }}
          className="flex items-center gap-2.5 text-slate-900 dark:text-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight">RepoPulse</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <nav aria-label="Dashboard sections" className="space-y-1">
          <p className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">
            {payload?.mode === 'user' ? 'Portfolio views' : 'Repository views'}
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div>
          <p className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">
            Quick examples
          </p>
          <div className="space-y-0.5">
            {QUICK_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => void analyzeTarget(example)}
                className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-mono text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors truncate cursor-pointer"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {recent.length > 0 && (
          <div>
            <div className="px-3 flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Recent</p>
              <button
                type="button"
                onClick={() => {
                  setRecent([]);
                  saveRecentLookups([]);
                }}
                aria-label="Clear recent history"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-0.5">
              {recent.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => void analyzeTarget(item.label)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                    {item.label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                    {item.subtitle}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs text-slate-500 dark:text-slate-400">Appearance</span>
        <button
          type="button"
          onClick={() => setIsDark((prev) => !prev)}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isDark ? (
            <>
              <Sun className="w-3.5 h-3.5" />
              Light
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" />
              Dark
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-10 flex flex-col">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 whitespace-nowrap">
                {payload?.mode === 'user' ? 'Portfolio' : 'Repository'}
              </span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate font-mono text-[13px]">
                {currentLabel}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 flex-1 sm:flex-initial sm:w-[400px] md:w-[440px] max-w-full">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="username, owner/repo, or github.com URL"
                aria-label="GitHub username, repository, or URL"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analyze
            </button>
          </form>
        </header>

        {/* Inline Validation Error */}
        {validationError && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 lg:mx-8 mt-4 px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              {validationError}
            </span>
            <button
              type="button"
              onClick={() => setValidationError(null)}
              aria-label="Dismiss validation error"
              className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {fetchError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-red-900 dark:text-red-200">
                    Unable to load target
                  </h2>
                  <p className="text-sm text-red-800 dark:text-red-300 mt-0.5">{fetchError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void analyzeTarget(inputValue, { refresh: true })}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 text-red-900 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                Try again
              </button>
            </div>
          )}

          {loading ? (
            <LoadingSkeleton />
          ) : !payload ? (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                Inspect any public GitHub profile or repository
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-lg mx-auto">
                Enter a username, <code className="font-mono">owner/repo</code>, or full GitHub URL above to visualize commit activity, languages, issue and PR trends, and README quality.
              </p>
            </section>
          ) : (
            <>
              {payload.source === 'sample' && payload.notice && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Sample snapshot:</strong> {payload.notice}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void analyzeTarget(
                        payload.mode === 'repo' ? payload.repo.fullName : payload.profile.login,
                        { refresh: true, preserveSection: true }
                      )
                    }
                    className="underline font-medium hover:opacity-80 cursor-pointer whitespace-nowrap"
                  >
                    Retry live API
                  </button>
                </div>
              )}

              {/* Entity Header */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                  <div className="flex items-start gap-4 min-w-0">
                    <AvatarBadge
                      src={payload.mode === 'repo' ? payload.owner.avatarUrl : payload.profile.avatarUrl}
                      label={payload.mode === 'repo' ? payload.owner.login : payload.profile.login}
                    />
                    <div className="min-w-0">
                      {payload.mode === 'repo' && (
                        <button
                          type="button"
                          onClick={() => void analyzeTarget(payload.owner.login)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline mb-1 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                          View {payload.owner.login} portfolio
                        </button>
                      )}

                      <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
                        {payload.mode === 'repo'
                          ? payload.repo.fullName
                          : payload.profile.name || payload.profile.login}
                      </h1>

                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
                        {payload.mode === 'repo'
                          ? payload.repo.description || 'No description provided for this repository.'
                          : payload.profile.bio || `Public GitHub portfolio for @${payload.profile.login}.`}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-3 text-xs text-slate-500 dark:text-slate-400">
                        {payload.mode === 'repo' ? (
                          <>
                            {payload.repo.language && <span>{payload.repo.language}</span>}
                            {payload.repo.license && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{payload.repo.license}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>Branch {payload.repo.defaultBranch}</span>
                            <span aria-hidden="true">·</span>
                            <span>Pushed {formatRelativeDate(payload.repo.pushedAt)}</span>
                            {payload.repo.homepage && sanitizeExternalUrl(payload.repo.homepage) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <a
                                  href={sanitizeExternalUrl(payload.repo.homepage) as string}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-indigo-700 dark:text-indigo-400 hover:underline"
                                >
                                  Docs / Live site
                                </a>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            <span>@{payload.profile.login}</span>
                            {payload.profile.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{payload.profile.location}</span>
                              </>
                            )}
                            {payload.profile.company && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{payload.profile.company}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>Joined {new Date(payload.profile.createdAt).getUTCFullYear()}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void analyzeTarget(
                          payload.mode === 'repo' ? payload.repo.fullName : payload.profile.login,
                          { refresh: true, preserveSection: true }
                        )
                      }
                      aria-label="Refresh data"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Refresh
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyMarkdown}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {copiedMd ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy report
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      JSON
                    </button>

                    <a
                      href={sanitizeExternalUrl(
                        payload.mode === 'repo' ? payload.repo.htmlUrl : payload.profile.htmlUrl
                      ) ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      GitHub
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </section>

              {/* Inline Section Tabs for narrow screens / quick switching */}
              <div
                className="flex lg:hidden items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto"
                role="tablist"
                aria-label="Mobile section tabs"
              >
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={activeSection === item.id}
                    onClick={() => setActiveSection(item.id)}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeSection === item.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* REPO MODE VIEWS */}
              {payload.mode === 'repo' && (
                <>
                  {activeSection === 'overview' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Stars</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {formatCompactNumber(payload.repo.stars)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {formatCompactNumber(payload.repo.forks)} forks
                            {payload.contributorsCount !== null
                              ? ` · ${payload.contributorsCount} contributors`
                              : ''}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Health checklist</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {payload.healthScore}/100
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {payload.healthSignals.filter((s) => s.passed).length} of{' '}
                            {payload.healthSignals.length} checks passed
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">README quality</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {payload.readmeAudit.score}/100
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {payload.readmeAudit.wordCount.toLocaleString()} words ·{' '}
                            {payload.readmeAudit.headingCount} headings
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Issue velocity</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {formatDurationHours(payload.issuesAndPrs.medianIssueCloseHours)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {payload.repo.openIssues.toLocaleString()} open total
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <div className="xl:col-span-2">
                          <CommitChart
                            data={payload.weeklyCommits}
                            title="Commit activity"
                            subtitle={payload.commitsSourceNote}
                            isDark={isDark}
                          />
                        </div>
                        <LanguageBreakdown
                          languages={payload.languages}
                          subtitle="Share of repository source code by bytes"
                          isDark={isDark}
                        />
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                        <RepoHealthList
                          signals={payload.healthSignals}
                          healthScore={payload.healthScore}
                        />

                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
                          <div>
                            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                              Quick summary
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Snapshot of issues, pull requests, and documentation depth
                            </p>

                            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                              <div className="py-3 border-t border-slate-100 dark:border-slate-800">
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Open vs closed issues</dt>
                                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                                  {payload.issuesAndPrs.openIssues} / {payload.issuesAndPrs.closedIssues}
                                </dd>
                              </div>
                              <div className="py-3 border-t border-slate-100 dark:border-slate-800">
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Open vs closed PRs</dt>
                                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                                  {payload.issuesAndPrs.openPrs} / {payload.issuesAndPrs.closedPrs}
                                </dd>
                              </div>
                              <div className="py-3 border-t border-slate-100 dark:border-slate-800">
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Median PR close time</dt>
                                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                                  {formatDurationHours(payload.issuesAndPrs.medianPrCloseHours)}
                                </dd>
                              </div>
                              <div className="py-3 border-t border-slate-100 dark:border-slate-800">
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Stale open items (&gt;30d)</dt>
                                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                                  {payload.issuesAndPrs.staleOpenCount}
                                </dd>
                              </div>
                            </dl>

                            {payload.repo.topics.length > 0 && (
                              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Topics</p>
                                <p className="text-xs font-mono text-slate-700 dark:text-slate-300 leading-relaxed">
                                  {payload.repo.topics.join(' · ')}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="mt-6 flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setActiveSection('issues')}
                              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                            >
                              Inspect issues &amp; PRs
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveSection('readme')}
                              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Open README audit
                            </button>
                          </div>
                        </section>
                      </div>
                    </div>
                  )}

                  {activeSection === 'issues' && (
                    <IssuePrView summary={payload.issuesAndPrs} isDark={isDark} />
                  )}

                  {activeSection === 'readme' && (
                    <ReadmeAuditView audit={payload.readmeAudit} readmeRaw={payload.readmeRaw} />
                  )}
                </>
              )}

              {/* USER PORTFOLIO MODE VIEWS */}
              {payload.mode === 'user' && (
                <>
                  {activeSection === 'overview' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Public repos</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {payload.profile.publicRepos.toLocaleString()}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {payload.portfolioHealth.activeLast90Days} of {payload.repos.length} fetched active (90d)
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Total stars</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {formatCompactNumber(payload.portfolioHealth.totalStars)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {formatCompactNumber(payload.portfolioHealth.totalForks)} forks total
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Followers</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {formatCompactNumber(payload.profile.followers)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            Following {formatCompactNumber(payload.profile.following)}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Recent push events</p>
                          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                            {payload.recentEventsSummary.pushEvents}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {payload.recentEventsSummary.prEvents} PRs · {payload.recentEventsSummary.issueEvents} issues
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <div className="xl:col-span-2">
                          <CommitChart
                            data={payload.weeklyActivity}
                            title="Recent public activity"
                            subtitle="Estimated commits from recent public push events (past 8 weeks)"
                            isDark={isDark}
                          />
                        </div>
                        <LanguageBreakdown
                          languages={payload.languages}
                          subtitle="Weighted by repository size across public repos"
                          isDark={isDark}
                        />
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <PortfolioCoverage health={payload.portfolioHealth} />
                        <div className="xl:col-span-2">
                          <RepoTable
                            repos={payload.repos.slice(0, 6)}
                            onSelectRepo={(fullName) => void analyzeTarget(fullName)}
                            compact
                          />
                          {payload.repos.length > 6 && (
                            <div className="mt-3 text-right">
                              <button
                                type="button"
                                onClick={() => setActiveSection('repos')}
                                className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                View all {payload.repos.length} repositories
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeSection === 'repos' && (
                    <RepoTable
                      repos={payload.repos}
                      onSelectRepo={(fullName) => void analyzeTarget(fullName)}
                    />
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
