import type { RepoAnalysisPayload, UserAnalysisPayload, IssuePrItem, RepoSummary } from '../types/github';
import {
  analyzeReadme,
  computeIssuePrTrends,
  computeLanguageBreakdown,
  computePortfolioHealth,
  computeRepoHealthSignals,
} from './githubAnalysis';

const SAMPLE_README = `# Vite

![CI](https://img.shields.io/badge/build-passing-brightgreen)

Next generation frontend tooling designed for instant server start, lightning-fast HMR, and optimized production builds powered by Rollup.

## Key Features

- Instant dev server start with native ES modules
- Fast hot module replacement that stays snappy as apps scale
- Out-of-the-box support for TypeScript, JSX, CSS, and assets
- Optimized Rollup builds with smart chunking

## Installation

\`\`\`bash
npm create vite@latest my-app
cd my-app
npm install
npm run dev
\`\`\`

## Usage

Configure plugins and aliases inside \`vite.config.ts\`:

\`\`\`ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
\`\`\`

Read the full [Vite documentation](https://vite.dev) for SSR guides, environment variables, and plugin API references.

## Contributing

Contributions are welcome. Check the contributing guide before submitting a pull request.

## License

MIT License
`;

export function createSampleRepoPayload(owner: string, repo: string, reason: string): RepoAnalysisPayload {
  const now = new Date('2026-12-20T12:00:00Z');
  const weeks = [
    22, 31, 18, 40, 29, 44, 37, 25, 48, 33, 27, 52,
  ].map((commits, idx) => {
    const start = new Date(now.getTime() - (11 - idx) * 7 * 24 * 36e5);
    return {
      weekStart: start.toISOString(),
      weekLabel: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      commits,
    };
  });

  const sampleItems: IssuePrItem[] = [
    {
      id: 1,
      number: 1842,
      title: 'Fix CSS source map offset in production builds',
      state: 'closed',
      isPr: true,
      merged: true,
      author: 'contributor-a',
      htmlUrl: `https://github.com/${owner}/${repo}/pull/1842`,
      createdAt: '2026-12-16T08:00:00Z',
      closedAt: '2026-12-17T10:00:00Z',
      comments: 4,
      labels: ['bug'],
    },
    {
      id: 2,
      number: 1841,
      title: 'Support custom asset hashing pattern',
      state: 'open',
      isPr: true,
      merged: false,
      author: 'contributor-b',
      htmlUrl: `https://github.com/${owner}/${repo}/pull/1841`,
      createdAt: '2026-12-14T15:00:00Z',
      closedAt: null,
      comments: 6,
      labels: ['enhancement'],
    },
    {
      id: 3,
      number: 1840,
      title: 'HMR disconnect warning in strict proxy environments',
      state: 'open',
      isPr: false,
      merged: false,
      author: 'reporter-c',
      htmlUrl: `https://github.com/${owner}/${repo}/issues/1840`,
      createdAt: '2026-12-10T11:00:00Z',
      closedAt: null,
      comments: 5,
      labels: ['hmr'],
    },
    {
      id: 4,
      number: 1839,
      title: 'Update TypeScript config guide in docs',
      state: 'closed',
      isPr: false,
      merged: false,
      author: 'reporter-d',
      htmlUrl: `https://github.com/${owner}/${repo}/issues/1839`,
      createdAt: '2026-12-03T09:00:00Z',
      closedAt: '2026-12-04T21:00:00Z',
      comments: 2,
      labels: ['documentation'],
    },
    {
      id: 5,
      number: 1838,
      title: 'Optimize dependency pre-bundling cache key',
      state: 'closed',
      isPr: true,
      merged: true,
      author: 'contributor-e',
      htmlUrl: `https://github.com/${owner}/${repo}/pull/1838`,
      createdAt: '2026-11-28T10:00:00Z',
      closedAt: '2026-11-30T14:00:00Z',
      comments: 7,
      labels: ['performance'],
    },
    {
      id: 6,
      number: 1837,
      title: 'Add regression test for worker module URL resolution',
      state: 'closed',
      isPr: false,
      merged: false,
      author: 'reporter-f',
      htmlUrl: `https://github.com/${owner}/${repo}/issues/1837`,
      createdAt: '2026-11-20T12:00:00Z',
      closedAt: '2026-11-24T12:00:00Z',
      comments: 3,
      labels: ['test'],
    },
    {
      id: 7,
      number: 1836,
      title: 'Clarify SSR external config for dual packages',
      state: 'open',
      isPr: false,
      merged: false,
      author: 'reporter-g',
      htmlUrl: `https://github.com/${owner}/${repo}/issues/1836`,
      createdAt: '2026-11-05T12:00:00Z',
      closedAt: null,
      comments: 8,
      labels: ['ssr'],
    },
    {
      id: 8,
      number: 1835,
      title: 'Improve build error formatting for missing CSS imports',
      state: 'closed',
      isPr: true,
      merged: true,
      author: 'contributor-h',
      htmlUrl: `https://github.com/${owner}/${repo}/pull/1835`,
      createdAt: '2026-11-12T08:00:00Z',
      closedAt: '2026-11-13T16:00:00Z',
      comments: 2,
      labels: ['dx'],
    },
  ];

  const repoSummary: RepoSummary = {
    id: 123456,
    name: repo,
    fullName: `${owner}/${repo}`,
    description: 'Sample snapshot shown while live GitHub API is unavailable or rate-limited.',
    htmlUrl: `https://github.com/${owner}/${repo}`,
    homepage: 'https://vite.dev',
    language: 'TypeScript',
    stars: 71400,
    forks: 6520,
    openIssues: 428,
    watchers: 71400,
    sizeKb: 42810,
    topics: ['typescript', 'build-tool', 'frontend', 'hmr'],
    license: 'MIT',
    archived: false,
    fork: false,
    defaultBranch: 'main',
    createdAt: '2020-04-21T05:00:00Z',
    updatedAt: '2026-12-19T18:00:00Z',
    pushedAt: '2026-12-19T18:00:00Z',
  };

  const readmeAudit = analyzeReadme(SAMPLE_README);
  const { signals, healthScore } = computeRepoHealthSignals(
    repoSummary,
    readmeAudit,
    weeks.reduce((s, w) => s + w.commits, 0),
    now
  );

  return {
    mode: 'repo',
    source: 'sample',
    notice: reason,
    fetchedAt: now.toISOString(),
    rateLimit: { remaining: 0, limit: 60, resetAt: null },
    repo: repoSummary,
    owner: {
      login: owner,
      avatarUrl: '',
      htmlUrl: `https://github.com/${owner}`,
      type: 'Organization',
    },
    contributorsCount: 980,
    weeklyCommits: weeks,
    commitsSourceNote: 'Sample 12-week commit trend (live GitHub API unavailable)',
    languages: computeLanguageBreakdown({
      TypeScript: 684000,
      JavaScript: 215000,
      CSS: 48000,
      HTML: 31000,
      Vue: 19000,
      Shell: 12000,
    }),
    issuesAndPrs: computeIssuePrTrends(sampleItems, now),
    readmeRaw: SAMPLE_README,
    readmeAudit,
    healthSignals: signals,
    healthScore,
  };
}

export function createSampleUserPayload(username: string, reason: string): UserAnalysisPayload {
  const now = new Date('2026-12-20T12:00:00Z');
  const repos: RepoSummary[] = [
    {
      id: 1,
      name: 'repopulse-cli',
      fullName: `${username}/repopulse-cli`,
      description: 'Command-line repository health checker with Markdown export.',
      htmlUrl: `https://github.com/${username}/repopulse-cli`,
      homepage: 'https://example.com/repopulse',
      language: 'TypeScript',
      stars: 420,
      forks: 58,
      openIssues: 6,
      watchers: 420,
      sizeKb: 1450,
      topics: ['cli', 'github', 'typescript'],
      license: 'MIT',
      archived: false,
      fork: false,
      defaultBranch: 'main',
      createdAt: '2025-03-10T00:00:00Z',
      updatedAt: '2026-12-18T00:00:00Z',
      pushedAt: '2026-12-18T00:00:00Z',
    },
    {
      id: 2,
      name: 'api-workbench',
      fullName: `${username}/api-workbench`,
      description: 'Minimal browser REST client with environment variables and curl export.',
      htmlUrl: `https://github.com/${username}/api-workbench`,
      homepage: null,
      language: 'TypeScript',
      stars: 215,
      forks: 29,
      openIssues: 4,
      watchers: 215,
      sizeKb: 2200,
      topics: ['react', 'developer-tools'],
      license: 'Apache-2.0',
      archived: false,
      fork: false,
      defaultBranch: 'main',
      createdAt: '2024-11-05T00:00:00Z',
      updatedAt: '2026-11-29T00:00:00Z',
      pushedAt: '2026-11-29T00:00:00Z',
    },
    {
      id: 3,
      name: 'grid-pathfinder',
      fullName: `${username}/grid-pathfinder`,
      description: 'Interactive visualizer for A*, Dijkstra, and BFS pathfinding.',
      htmlUrl: `https://github.com/${username}/grid-pathfinder`,
      homepage: 'https://example.com/pathfinder',
      language: 'JavaScript',
      stars: 164,
      forks: 21,
      openIssues: 2,
      watchers: 164,
      sizeKb: 890,
      topics: ['algorithms', 'visualization'],
      license: 'MIT',
      archived: false,
      fork: false,
      defaultBranch: 'main',
      createdAt: '2024-06-14T00:00:00Z',
      updatedAt: '2026-10-12T00:00:00Z',
      pushedAt: '2026-10-12T00:00:00Z',
    },
    {
      id: 4,
      name: 'log-digest-py',
      fullName: `${username}/log-digest-py`,
      description: 'Fast Python utility for summarizing structured JSON server logs.',
      htmlUrl: `https://github.com/${username}/log-digest-py`,
      homepage: null,
      language: 'Python',
      stars: 92,
      forks: 11,
      openIssues: 3,
      watchers: 92,
      sizeKb: 420,
      topics: ['python', 'logging'],
      license: 'MIT',
      archived: false,
      fork: false,
      defaultBranch: 'main',
      createdAt: '2023-08-01T00:00:00Z',
      updatedAt: '2025-05-01T00:00:00Z',
      pushedAt: '2025-05-01T00:00:00Z',
    },
  ];

  const weeklyActivity = [6, 12, 9, 14, 19, 8, 16, 22].map((commits, idx) => {
    const start = new Date(now.getTime() - (7 - idx) * 7 * 24 * 36e5);
    return {
      weekStart: start.toISOString(),
      weekLabel: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      commits,
    };
  });

  const langTotals: Record<string, number> = {};
  for (const r of repos) {
    if (r.language) langTotals[r.language] = (langTotals[r.language] ?? 0) + Math.max(1, r.sizeKb);
  }

  return {
    mode: 'user',
    source: 'sample',
    notice: reason,
    fetchedAt: now.toISOString(),
    rateLimit: { remaining: 0, limit: 60, resetAt: null },
    profile: {
      login: username,
      name: username,
      avatarUrl: '',
      bio: 'Sample portfolio snapshot shown while the live GitHub API is unavailable or rate-limited.',
      company: null,
      location: 'Earth',
      blog: null,
      htmlUrl: `https://github.com/${username}`,
      publicRepos: repos.length,
      followers: 148,
      following: 32,
      createdAt: '2020-01-15T00:00:00Z',
      twitterUsername: null,
    },
    repos,
    weeklyActivity,
    languages: computeLanguageBreakdown(langTotals),
    portfolioHealth: computePortfolioHealth(repos, now),
    recentEventsSummary: {
      pushEvents: 18,
      prEvents: 5,
      issueEvents: 4,
      reviewEvents: 3,
    },
  };
}
