import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import {
  analyzeReadme,
  computeIssuePrTrends,
  computeLanguageBreakdown,
  computePortfolioHealth,
  computeRepoHealthSignals,
  isValidOwner,
  isValidRepo,
} from './src/utils/githubAnalysis';
import type {
  IssuePrItem,
  RateLimitInfo,
  RepoAnalysisPayload,
  RepoSummary,
  UserAnalysisPayload,
  WeeklyActivityPoint,
} from './src/types/github';
import { createSampleRepoPayload, createSampleUserPayload } from './src/utils/fallbackData';

const GITHUB_API_BASE = 'https://api.github.com';
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const PORT = Number(process.env.PORT) || 3000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<UserAnalysisPayload | RepoAnalysisPayload>>();

function getCached<T extends UserAnalysisPayload | RepoAnalysisPayload>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached(key: string, value: UserAnalysisPayload | RepoAnalysisPayload): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

interface GitHubFetchResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  headers: Headers;
  rateLimit: RateLimitInfo;
}

function readRateLimit(headers: Headers): RateLimitInfo {
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const limitRaw = headers.get('x-ratelimit-limit');
  const resetRaw = headers.get('x-ratelimit-reset');
  return {
    remaining: remainingRaw !== null ? Number(remainingRaw) : null,
    limit: limitRaw !== null ? Number(limitRaw) : null,
    resetAt: resetRaw !== null ? new Date(Number(resetRaw) * 1000).toISOString() : null,
  };
}

async function fetchGitHub<T>(apiPath: string): Promise<GitHubFetchResult<T>> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'RepoPulse-Health-Analyzer/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const response = await fetch(`${GITHUB_API_BASE}${apiPath}`, {
    headers,
    signal: AbortSignal.timeout(8000),
  });

  const rateLimit = readRateLimit(response.headers);
  if (!response.ok || response.status === 202 || response.status === 204) {
    return {
      ok: false,
      status: response.status,
      data: null,
      headers: response.headers,
      rateLimit,
    };
  }

  const data = (await response.json()) as T;
  return {
    ok: true,
    status: response.status,
    data,
    headers: response.headers,
    rateLimit,
  };
}

interface RawRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  watchers_count: number;
  size: number;
  topics?: string[];
  license?: { spdx_id?: string | null; name?: string | null } | null;
  archived: boolean;
  fork: boolean;
  default_branch: string;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  owner?: {
    login: string;
    avatar_url: string;
    html_url: string;
    type: string;
  };
}

function mapRepo(r: RawRepo): RepoSummary {
  return {
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    description: r.description ?? null,
    htmlUrl: r.html_url,
    homepage: r.homepage || null,
    language: r.language ?? null,
    stars: r.stargazers_count ?? 0,
    forks: r.forks_count ?? 0,
    openIssues: r.open_issues_count ?? 0,
    watchers: r.watchers_count ?? 0,
    sizeKb: r.size ?? 0,
    topics: Array.isArray(r.topics) ? r.topics : [],
    license:
      r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION'
        ? r.license.spdx_id
        : r.license?.name ?? null,
    archived: Boolean(r.archived),
    fork: Boolean(r.fork),
    defaultBranch: r.default_branch ?? 'main',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    pushedAt: r.pushed_at,
  };
}

function buildWeeklyBucketsFromDates(dates: string[], weekCount = 12): WeeklyActivityPoint[] {
  const now = Date.now();
  const msPerWeek = 7 * 24 * 36e5;
  const buckets: { start: number; end: number; label: string; count: number }[] = [];

  for (let i = weekCount - 1; i >= 0; i--) {
    const end = now - i * msPerWeek;
    const start = end - msPerWeek;
    const d = new Date(start + msPerWeek / 2);
    buckets.push({
      start,
      end,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      count: 0,
    });
  }

  for (const iso of dates) {
    const ts = new Date(iso).getTime();
    if (!Number.isFinite(ts)) continue;
    for (const b of buckets) {
      if (ts >= b.start && ts <= b.end) {
        b.count += 1;
        break;
      }
    }
  }

  return buckets.map((b) => ({
    weekLabel: b.label,
    weekStart: new Date(b.start).toISOString(),
    commits: b.count,
  }));
}

function parseLinkHeaderLastPage(linkHeader: string | null): number | null {
  if (!linkHeader) return null;
  const match = linkHeader.match(/[?&]page=(\d+)>;\s*rel="last"/);
  return match ? Number(match[1]) : null;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/github/user/:username', async (req: Request, res: Response) => {
  const username = String(req.params.username ?? '').trim();
  if (!isValidOwner(username)) {
    res.status(400).json({ error: 'Invalid GitHub username format.' });
    return;
  }

  const cacheKey = `user:${username.toLowerCase()}`;
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh) {
    const cached = getCached<UserAnalysisPayload>(cacheKey);
    if (cached) {
      res.json({ ...cached, source: 'cache' });
      return;
    }
  }

  try {
    const safeUser = encodeURIComponent(username);
    const [profileRes, reposRes, eventsRes] = await Promise.all([
      fetchGitHub<{
        login: string;
        name: string | null;
        avatar_url: string;
        bio: string | null;
        company: string | null;
        location: string | null;
        blog: string | null;
        html_url: string;
        public_repos: number;
        followers: number;
        following: number;
        created_at: string;
        twitter_username: string | null;
      }>(`/users/${safeUser}`),
      fetchGitHub<RawRepo[]>(`/users/${safeUser}/repos?per_page=100&sort=pushed`),
      fetchGitHub<Array<{ type: string; created_at: string; payload?: { size?: number } }>>(
        `/users/${safeUser}/events/public?per_page=100`
      ),
    ]);

    if (profileRes.status === 404) {
      res.status(404).json({ error: `GitHub user "${username}" was not found.` });
      return;
    }

    if (profileRes.status === 403 || profileRes.status === 429) {
      const sample = createSampleUserPayload(
        username,
        'GitHub API rate limit reached for unauthenticated requests. Showing a sample snapshot.'
      );
      res.status(200).json(sample);
      return;
    }

    if (!profileRes.ok || !profileRes.data) {
      const sample = createSampleUserPayload(
        username,
        'Could not reach the live GitHub API right now. Showing a sample snapshot.'
      );
      res.status(200).json(sample);
      return;
    }

    const repos = (reposRes.ok && Array.isArray(reposRes.data) ? reposRes.data : []).map(mapRepo);
    const langWeights: Record<string, number> = {};
    for (const r of repos) {
      if (!r.fork && r.language) {
        langWeights[r.language] = (langWeights[r.language] ?? 0) + Math.max(10, r.sizeKb);
      }
    }
    if (Object.keys(langWeights).length === 0) {
      for (const r of repos) {
        if (r.language) {
          langWeights[r.language] = (langWeights[r.language] ?? 0) + Math.max(10, r.sizeKb);
        }
      }
    }

    const events = eventsRes.ok && Array.isArray(eventsRes.data) ? eventsRes.data : [];
    let pushEvents = 0;
    let prEvents = 0;
    let issueEvents = 0;
    let reviewEvents = 0;
    const commitDates: string[] = [];

    for (const ev of events) {
      if (ev.type === 'PushEvent') {
        pushEvents += 1;
        const size = Math.min(20, Math.max(1, ev.payload?.size ?? 1));
        for (let i = 0; i < size; i++) {
          commitDates.push(ev.created_at);
        }
      } else if (ev.type === 'PullRequestEvent') {
        prEvents += 1;
      } else if (ev.type === 'IssuesEvent') {
        issueEvents += 1;
      } else if (ev.type === 'PullRequestReviewEvent') {
        reviewEvents += 1;
      }
    }

    const payload: UserAnalysisPayload = {
      mode: 'user',
      source: 'live',
      fetchedAt: new Date().toISOString(),
      rateLimit: profileRes.rateLimit,
      profile: {
        login: profileRes.data.login,
        name: profileRes.data.name,
        avatarUrl: profileRes.data.avatar_url,
        bio: profileRes.data.bio,
        company: profileRes.data.company,
        location: profileRes.data.location,
        blog: profileRes.data.blog || null,
        htmlUrl: profileRes.data.html_url,
        publicRepos: profileRes.data.public_repos,
        followers: profileRes.data.followers,
        following: profileRes.data.following,
        createdAt: profileRes.data.created_at,
        twitterUsername: profileRes.data.twitter_username,
      },
      repos,
      weeklyActivity: buildWeeklyBucketsFromDates(commitDates, 8),
      languages: computeLanguageBreakdown(langWeights),
      portfolioHealth: computePortfolioHealth(repos),
      recentEventsSummary: {
        pushEvents,
        prEvents,
        issueEvents,
        reviewEvents,
      },
    };

    setCached(cacheKey, payload);
    res.json(payload);
  } catch {
    const sample = createSampleUserPayload(
      username,
      'Network connection to GitHub API timed out. Showing a sample snapshot.'
    );
    res.status(200).json(sample);
  }
});

app.get('/api/github/repo/:owner/:repo', async (req: Request, res: Response) => {
  const owner = String(req.params.owner ?? '').trim();
  const repo = String(req.params.repo ?? '').trim();

  if (!isValidOwner(owner) || !isValidRepo(repo)) {
    res.status(400).json({ error: 'Invalid GitHub owner or repository name.' });
    return;
  }

  const cacheKey = `repo:${owner.toLowerCase()}/${repo.toLowerCase()}`;
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh) {
    const cached = getCached<RepoAnalysisPayload>(cacheKey);
    if (cached) {
      res.json({ ...cached, source: 'cache' });
      return;
    }
  }

  try {
    const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const [repoRes, langsRes, issuesRes, readmeRes, statsRes, contribRes] = await Promise.all([
      fetchGitHub<RawRepo>(base),
      fetchGitHub<Record<string, number>>(`${base}/languages`),
      fetchGitHub<
        Array<{
          id: number;
          number: number;
          title: string;
          state: 'open' | 'closed';
          pull_request?: { merged_at?: string | null };
          user?: { login?: string };
          html_url: string;
          created_at: string;
          closed_at: string | null;
          comments: number;
          labels?: Array<{ name?: string }>;
        }>
      >(`${base}/issues?state=all&per_page=100&sort=created&direction=desc`),
      fetchGitHub<{ content?: string; encoding?: string }>(`${base}/readme`),
      fetchGitHub<Array<{ week: number; total: number }>>(`${base}/stats/commit_activity`),
      fetchGitHub<Array<{ login: string }>>(`${base}/contributors?per_page=1&anon=false`),
    ]);

    if (repoRes.status === 404) {
      res.status(404).json({ error: `Repository "${owner}/${repo}" was not found or is private.` });
      return;
    }

    if (repoRes.status === 403 || repoRes.status === 429) {
      const sample = createSampleRepoPayload(
        owner,
        repo,
        'GitHub API rate limit reached for unauthenticated requests. Showing a sample snapshot.'
      );
      res.status(200).json(sample);
      return;
    }

    if (!repoRes.ok || !repoRes.data) {
      const sample = createSampleRepoPayload(
        owner,
        repo,
        'Could not reach the live GitHub API right now. Showing a sample snapshot.'
      );
      res.status(200).json(sample);
      return;
    }

    let weeklyCommits: WeeklyActivityPoint[] = [];
    let commitsSourceNote = 'Weekly commit activity (past 12 weeks)';

    if (statsRes.ok && Array.isArray(statsRes.data) && statsRes.data.length > 0) {
      weeklyCommits = statsRes.data.slice(-12).map((w) => {
        const d = new Date(w.week * 1000);
        return {
          weekStart: d.toISOString(),
          weekLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
          commits: w.total ?? 0,
        };
      });
    } else {
      // GitHub often returns 202 while computing stats/commit_activity; fall back to recent commits endpoint
      const recentCommitsRes = await fetchGitHub<
        Array<{ commit?: { author?: { date?: string }; committer?: { date?: string } } }>
      >(`${base}/commits?per_page=100`);

      const dates =
        recentCommitsRes.ok && Array.isArray(recentCommitsRes.data)
          ? recentCommitsRes.data
              .map((c) => c.commit?.author?.date ?? c.commit?.committer?.date ?? '')
              .filter(Boolean)
          : [];
      weeklyCommits = buildWeeklyBucketsFromDates(dates, 12);
      commitsSourceNote = 'Derived from the 100 most recent commits';
    }

    let readmeRaw: string | null = null;
    if (readmeRes.ok && readmeRes.data?.content) {
      try {
        readmeRaw = Buffer.from(readmeRes.data.content, 'base64').toString('utf8');
      } catch {
        readmeRaw = null;
      }
    }

    const mappedIssues: IssuePrItem[] = (
      issuesRes.ok && Array.isArray(issuesRes.data) ? issuesRes.data : []
    ).map((item) => ({
      id: item.id,
      number: item.number,
      title: item.title,
      state: item.state,
      isPr: Boolean(item.pull_request),
      merged: Boolean(item.pull_request?.merged_at),
      author: item.user?.login ?? 'unknown',
      htmlUrl: item.html_url,
      createdAt: item.created_at,
      closedAt: item.closed_at,
      comments: item.comments ?? 0,
      labels: (item.labels ?? []).map((l) => l.name ?? '').filter(Boolean),
    }));

    const mappedRepo = mapRepo(repoRes.data);
    const readmeAudit = analyzeReadme(readmeRaw);
    const recentCommitsTotal = weeklyCommits.reduce((sum, w) => sum + w.commits, 0);
    const { signals, healthScore } = computeRepoHealthSignals(
      mappedRepo,
      readmeAudit,
      recentCommitsTotal
    );

    const lastPage = parseLinkHeaderLastPage(contribRes.headers.get('link'));
    const contributorsCount =
      lastPage ?? (contribRes.ok && Array.isArray(contribRes.data) ? contribRes.data.length : null);

    const payload: RepoAnalysisPayload = {
      mode: 'repo',
      source: 'live',
      fetchedAt: new Date().toISOString(),
      rateLimit: repoRes.rateLimit,
      repo: mappedRepo,
      owner: {
        login: repoRes.data.owner?.login ?? owner,
        avatarUrl: repoRes.data.owner?.avatar_url ?? '',
        htmlUrl: repoRes.data.owner?.html_url ?? `https://github.com/${owner}`,
        type: repoRes.data.owner?.type ?? 'User',
      },
      contributorsCount,
      weeklyCommits,
      commitsSourceNote,
      languages: computeLanguageBreakdown(langsRes.ok && langsRes.data ? langsRes.data : {}),
      issuesAndPrs: computeIssuePrTrends(mappedIssues),
      readmeRaw,
      readmeAudit,
      healthSignals: signals,
      healthScore,
    };

    setCached(cacheKey, payload);
    res.json(payload);
  } catch {
    const sample = createSampleRepoPayload(
      owner,
      repo,
      'Network connection to GitHub API timed out. Showing a sample snapshot.'
    );
    res.status(200).json(sample);
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RepoPulse server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
