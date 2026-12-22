import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeReadme,
  computeIssuePrTrends,
  computeLanguageBreakdown,
  computePortfolioHealth,
  parseGitHubTarget,
  sanitizeExternalUrl,
} from './githubAnalysis';
import type { IssuePrItem, RepoSummary } from '../types/github';

test('parseGitHubTarget handles usernames, owner/repo, URLs, and rejects invalid input', () => {
  assert.deepEqual(parseGitHubTarget('torvalds'), {
    valid: true,
    mode: 'user',
    owner: 'torvalds',
    key: 'torvalds',
  });

  assert.deepEqual(parseGitHubTarget('@vitejs/vite.git'), {
    valid: true,
    mode: 'repo',
    owner: 'vitejs',
    repo: 'vite',
    key: 'vitejs/vite',
  });

  assert.deepEqual(parseGitHubTarget('https://github.com/facebook/react/'), {
    valid: true,
    mode: 'repo',
    owner: 'facebook',
    repo: 'react',
    key: 'facebook/react',
  });

  const badHost = parseGitHubTarget('https://evil.example/facebook/react');
  assert.equal(badHost.valid, false);

  const traversal = parseGitHubTarget('../etc/passwd');
  assert.equal(traversal.valid, false);

  const empty = parseGitHubTarget('   ');
  assert.equal(empty.valid, false);
});

test('sanitizeExternalUrl blocks dangerous schemes', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('https://github.com/vitejs/vite'), 'https://github.com/vitejs/vite');
  assert.equal(sanitizeExternalUrl('example.com/docs'), 'https://example.com/docs');
});

test('computeLanguageBreakdown returns sorted percentages and groups tail into Other', () => {
  const result = computeLanguageBreakdown(
    {
      TypeScript: 500,
      JavaScript: 300,
      CSS: 100,
      HTML: 50,
      Shell: 20,
      Dockerfile: 15,
      Makefile: 10,
      Lua: 5,
    },
    6
  );

  assert.equal(result[0].name, 'TypeScript');
  assert.equal(result[0].percentage, 50);
  assert.equal(result[result.length - 1].name, 'Other');
  assert.equal(result[result.length - 1].value, 15);
  assert.deepEqual(computeLanguageBreakdown({}), []);
});

test('analyzeReadme grades complete README highly and missing README at 0', () => {
  const missing = analyzeReadme('');
  assert.equal(missing.score, 0);
  assert.equal(missing.checks.every((c) => !c.passed), true);

  const richReadme = `# Demo App

![Build](https://img.shields.io/badge/build-passing-green)
![Preview](https://example.com/preview.png)

A fast, focused developer analytics dashboard designed to inspect repository health, activity trends, and documentation completeness across public projects.

## Installation

\`\`\`bash
npm install
npm run dev
\`\`\`

## Usage

Run the local server and paste any repository name to visualize activity and quality checks. Here is a quick example:

\`\`\`ts
const result = parseGitHubTarget('vitejs/vite');
\`\`\`

See the [Documentation](https://example.com/docs) and [API Guide](https://example.com/api) for deeper configuration details, deployment workflows, caching behavior, and rate-limit guidance. Every chart is responsive across desktop and mobile viewports, and all exported reports use portable Markdown so teams can drop audits directly into pull requests or project wikis without extra tooling.

## Contributing

Contributions are welcome via issues and pull requests.

## License

MIT License
`;

  const audit = analyzeReadme(richReadme);
  assert.ok(audit.score >= 85, `Expected score >= 85, got ${audit.score}`);
  assert.ok(audit.codeBlockCount >= 2);
  assert.ok(audit.hasBadge);
});

test('computeIssuePrTrends separates PRs vs issues and computes median close duration', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  const items: IssuePrItem[] = [
    {
      id: 1,
      number: 1,
      title: 'Fix chart overflow',
      state: 'closed',
      isPr: false,
      merged: false,
      author: 'alice',
      htmlUrl: 'https://github.com/a/b/issues/1',
      createdAt: '2026-12-10T00:00:00Z',
      closedAt: '2026-12-11T00:00:00Z', // 24h
      comments: 2,
      labels: ['bug'],
    },
    {
      id: 2,
      number: 2,
      title: 'Add dark mode',
      state: 'closed',
      isPr: false,
      merged: false,
      author: 'bob',
      htmlUrl: 'https://github.com/a/b/issues/2',
      createdAt: '2026-12-12T00:00:00Z',
      closedAt: '2026-12-14T00:00:00Z', // 48h
      comments: 5,
      labels: [],
    },
    {
      id: 3,
      number: 3,
      title: 'Old open bug',
      state: 'open',
      isPr: false,
      merged: false,
      author: 'carol',
      htmlUrl: 'https://github.com/a/b/issues/3',
      createdAt: '2026-10-01T00:00:00Z', // stale > 30d
      closedAt: null,
      comments: 1,
      labels: [],
    },
    {
      id: 4,
      number: 4,
      title: 'Refactor parser',
      state: 'closed',
      isPr: true,
      merged: true,
      author: 'dave',
      htmlUrl: 'https://github.com/a/b/pull/4',
      createdAt: '2026-12-15T00:00:00Z',
      closedAt: '2026-12-15T12:00:00Z', // 12h
      comments: 3,
      labels: [],
    },
  ];

  const summary = computeIssuePrTrends(items, now);
  assert.equal(summary.openIssues, 1);
  assert.equal(summary.closedIssues, 2);
  assert.equal(summary.openPrs, 0);
  assert.equal(summary.closedPrs, 1);
  assert.equal(summary.medianIssueCloseHours, 36);
  assert.equal(summary.medianPrCloseHours, 12);
  assert.equal(summary.staleOpenCount, 1);
  assert.equal(summary.buckets.length, 8);
});

test('computePortfolioHealth aggregates stars, activity, and coverage percentages', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  const repos: RepoSummary[] = [
    {
      id: 1,
      name: 'alpha',
      fullName: 'dev/alpha',
      description: 'Active app',
      htmlUrl: 'https://github.com/dev/alpha',
      homepage: 'https://alpha.dev',
      language: 'TypeScript',
      stars: 120,
      forks: 15,
      openIssues: 4,
      watchers: 120,
      sizeKb: 400,
      topics: ['react', 'vite'],
      license: 'MIT',
      archived: false,
      fork: false,
      defaultBranch: 'main',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
      pushedAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 2,
      name: 'legacy',
      fullName: 'dev/legacy',
      description: null,
      htmlUrl: 'https://github.com/dev/legacy',
      homepage: null,
      language: 'JavaScript',
      stars: 30,
      forks: 5,
      openIssues: 2,
      watchers: 30,
      sizeKb: 200,
      topics: [],
      license: null,
      archived: false,
      fork: true,
      defaultBranch: 'main',
      createdAt: '2022-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
      pushedAt: '2024-01-01T00:00:00Z',
    },
  ];

  const health = computePortfolioHealth(repos, now);
  assert.equal(health.totalStars, 150);
  assert.equal(health.totalForks, 20);
  assert.equal(health.activeLast90Days, 1);
  assert.equal(health.staleOver1Year, 1);
  assert.equal(health.withDescriptionPct, 50);
  assert.equal(health.withLicensePct, 50);
  assert.equal(health.withHomepagePct, 50);
  assert.equal(health.withTopicsPct, 50);
});
