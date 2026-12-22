import type {
  IssuePrItem,
  IssuePrSummary,
  LanguageSlice,
  PortfolioHealth,
  ReadmeAudit,
  ReadmeCheckItem,
  RepoHealthSignals,
  RepoSummary,
  TrendBucket,
  UserAnalysisPayload,
  RepoAnalysisPayload,
} from '../types/github';

export type ParsedGitHubTarget =
  | { valid: true; mode: 'user'; owner: string; key: string }
  | { valid: true; mode: 'repo'; owner: string; repo: string; key: string }
  | { valid: false; error: string };

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178C6',
  JavaScript: '#D4A017',
  Python: '#3572A5',
  Rust: '#B7410E',
  Go: '#00ADD8',
  Java: '#B07219',
  'C++': '#D9466E',
  C: '#555555',
  'C#': '#178600',
  Ruby: '#9B111E',
  Swift: '#E85D04',
  Kotlin: '#7F52FF',
  PHP: '#4F5D95',
  HTML: '#E34C26',
  CSS: '#563D7C',
  SCSS: '#C6538C',
  Shell: '#4E9A06',
  Vue: '#41B883',
  Svelte: '#FF3E00',
  Dart: '#00B4AB',
  Scala: '#DC322F',
  Lua: '#000080',
  Jupyter: '#DA5B0B',
  'Jupyter Notebook': '#DA5B0B',
  Dockerfile: '#384D54',
  MDX: '#1B1F24',
  Other: '#64748B',
};

export function getLanguageColor(language: string): string {
  return LANGUAGE_COLORS[language] ?? '#4F46E5';
}

export function isValidOwner(owner: string): boolean {
  return OWNER_RE.test(owner);
}

export function isValidRepo(repo: string): boolean {
  return REPO_RE.test(repo) && repo !== '.' && repo !== '..';
}

export function parseGitHubTarget(rawInput: string): ParsedGitHubTarget {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a GitHub username, owner/repo, or github.com URL.' };
  }

  let candidate = trimmed;

  if (/^https?:\/\//i.test(candidate) || /^github\.com\//i.test(candidate)) {
    const withProtocol = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    try {
      const parsed = new URL(withProtocol);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'github.com' && host !== 'www.github.com') {
        return { valid: false, error: 'Only github.com links are supported.' };
      }
      candidate = parsed.pathname.replace(/^\/+|\/+$/g, '');
    } catch {
      return { valid: false, error: 'That link could not be parsed. Use owner/repo or a github.com URL.' };
    }
  }

  candidate = candidate.replace(/^@/, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  if (!candidate) {
    return { valid: false, error: 'Enter a GitHub username or repository name.' };
  }

  const parts = candidate.split('/').filter(Boolean);
  if (parts.length > 2) {
    return { valid: false, error: 'Use a username (e.g. sindresorhus) or owner/repo (e.g. vitejs/vite).' };
  }

  const owner = parts[0];
  if (!isValidOwner(owner)) {
    return { valid: false, error: `"${owner}" is not a valid GitHub username.` };
  }

  if (parts.length === 1) {
    return { valid: true, mode: 'user', owner, key: owner.toLowerCase() };
  }

  const repo = parts[1];
  if (!isValidRepo(repo)) {
    return { valid: false, error: `"${repo}" is not a valid GitHub repository name.` };
  }

  return {
    valid: true,
    mode: 'repo',
    owner,
    repo,
    key: `${owner.toLowerCase()}/${repo.toLowerCase()}`,
  };
}

export function sanitizeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function computeLanguageBreakdown(
  langMap: Record<string, number>,
  maxSlices = 6
): LanguageSlice[] {
  const entries = Object.entries(langMap)
    .filter(([name, value]) => Boolean(name) && Number.isFinite(value) && value > 0)
    .sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) return [];

  const total = entries.reduce((sum, [, val]) => sum + val, 0);
  if (total <= 0) return [];

  const primary = entries.slice(0, maxSlices);
  const rest = entries.slice(maxSlices);

  const slices: LanguageSlice[] = primary.map(([name, value]) => ({
    name,
    value,
    percentage: Math.round((value / total) * 1000) / 10,
    color: getLanguageColor(name),
  }));

  if (rest.length > 0) {
    const otherValue = rest.reduce((sum, [, val]) => sum + val, 0);
    slices.push({
      name: 'Other',
      value: otherValue,
      percentage: Math.round((otherValue / total) * 1000) / 10,
      color: getLanguageColor('Other'),
    });
  }

  return slices;
}

export function analyzeReadme(markdown: string | null | undefined): ReadmeAudit {
  const text = (markdown ?? '').trim();
  if (!text) {
    const emptyChecks: ReadmeCheckItem[] = [
      {
        id: 'present',
        label: 'README file present',
        passed: false,
        points: 0,
        maxPoints: 15,
        detail: 'No README.md found in repository root.',
        suggestion: 'Add a root README.md introducing what the project does and who it is for.',
      },
      {
        id: 'headings',
        label: 'Structured headings',
        passed: false,
        points: 0,
        maxPoints: 15,
        detail: '0 section headings detected.',
        suggestion: 'Organize content with clear H2 sections (Features, Install, Usage, License).',
      },
      {
        id: 'install',
        label: 'Installation instructions',
        passed: false,
        points: 0,
        maxPoints: 15,
        detail: 'Missing setup/install guidance.',
        suggestion: 'Document prerequisites and copy-paste install commands.',
      },
      {
        id: 'usage',
        label: 'Usage & examples',
        passed: false,
        points: 0,
        maxPoints: 15,
        detail: 'Missing usage section or runnable example.',
        suggestion: 'Show a concise quick-start snippet or command.',
      },
      {
        id: 'code',
        label: 'Code blocks',
        passed: false,
        points: 0,
        maxPoints: 10,
        detail: '0 fenced code blocks found.',
        suggestion: 'Include at least one fenced code block with syntax language hints.',
      },
      {
        id: 'visuals',
        label: 'Links, demo, or visuals',
        passed: false,
        points: 0,
        maxPoints: 10,
        detail: 'No images, badges, or documentation links detected.',
        suggestion: 'Add a screenshot, architecture diagram, or live demo link.',
      },
      {
        id: 'community',
        label: 'License & contributing notes',
        passed: false,
        points: 0,
        maxPoints: 10,
        detail: 'No license or contributing section referenced.',
        suggestion: 'State the project license and how others can open issues or PRs.',
      },
      {
        id: 'depth',
        label: 'Substantive depth (150+ words)',
        passed: false,
        points: 0,
        maxPoints: 10,
        detail: '0 words total.',
        suggestion: 'Write at least 150–300 concise words covering purpose, setup, and scope.',
      },
    ];

    return {
      score: 0,
      wordCount: 0,
      headingCount: 0,
      codeBlockCount: 0,
      linkCount: 0,
      imageCount: 0,
      hasBadge: false,
      checks: emptyChecks,
      missingSnippet: buildMissingReadmeSnippet(emptyChecks),
    };
  }

  const withoutCode = text.replace(/```[\s\S]*?```/g, ' ');
  const wordCount = withoutCode
    .replace(/[#>*_`~[\]()!|-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;

  const headingMatches = withoutCode.match(/^#{1,6}\s+.+/gm) ?? [];
  const htmlHeadingMatches = withoutCode.match(/<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>/gi) ?? [];
  const headingCount = headingMatches.length + htmlHeadingMatches.length;

  const codeFenceMatches = text.match(/```[\s\S]*?```/g) ?? [];
  const codeBlockCount = codeFenceMatches.length;

  const imageMatches = text.match(/!\[[^\]]*\]\([^)]+\)|<img\s/gi) ?? [];
  const imageCount = imageMatches.length;

  const linkMatches = text.match(/(?<!!)\[[^\]]+\]\([^)]+\)/g) ?? [];
  const linkCount = linkMatches.length;

  const hasBadge =
    /shields\.io|badgen\.net|github\.com\/[^/\s]+\/[^/\s]+\/actions\/workflows|badge/i.test(text);

  const lower = text.toLowerCase();
  const hasInstall =
    /\b(install|installation|getting started|quick\s?start|setup|npm i|npm install|pnpm add|yarn add|pip install|cargo install|go get|docker run)\b/.test(
      lower
    );
  const hasUsage = /\b(usage|example|examples|how to use|demo|api reference|commands)\b/.test(lower);
  const hasLicenseOrContributing =
    /\b(license|mit|apache|gpl|bsd|contributing|pull request|code of conduct)\b/.test(lower);

  const checks: ReadmeCheckItem[] = [
    {
      id: 'present',
      label: 'README file present',
      passed: true,
      points: 15,
      maxPoints: 15,
      detail: 'README.md detected in repository root.',
      suggestion: 'Keep the opening paragraph focused on the core problem and solution.',
    },
    {
      id: 'headings',
      label: 'Structured headings',
      passed: headingCount >= 3,
      points: headingCount >= 3 ? 15 : headingCount >= 1 ? 8 : 0,
      maxPoints: 15,
      detail: `${headingCount} heading${headingCount === 1 ? '' : 's'} detected.`,
      suggestion: 'Add at least 3 clear headings (e.g., Installation, Usage, License).',
    },
    {
      id: 'install',
      label: 'Installation instructions',
      passed: hasInstall,
      points: hasInstall ? 15 : 0,
      maxPoints: 15,
      detail: hasInstall ? 'Setup or install commands found.' : 'No install/setup section found.',
      suggestion: 'Add an Installation section with exact commands to run locally.',
    },
    {
      id: 'usage',
      label: 'Usage & examples',
      passed: hasUsage,
      points: hasUsage ? 15 : 0,
      maxPoints: 15,
      detail: hasUsage ? 'Usage or example guidance found.' : 'No usage or example section found.',
      suggestion: 'Add a Usage section showing a real example or screenshot walkthrough.',
    },
    {
      id: 'code',
      label: 'Code blocks',
      passed: codeBlockCount >= 1,
      points: codeBlockCount >= 2 ? 10 : codeBlockCount === 1 ? 7 : 0,
      maxPoints: 10,
      detail: `${codeBlockCount} fenced code block${codeBlockCount === 1 ? '' : 's'} found.`,
      suggestion: 'Include copy-pasteable fenced code blocks for install and basic usage.',
    },
    {
      id: 'visuals',
      label: 'Links, demo, or visuals',
      passed: imageCount >= 1 || linkCount >= 3 || hasBadge,
      points:
        imageCount >= 1 && linkCount >= 2
          ? 10
          : imageCount >= 1 || linkCount >= 3 || hasBadge
          ? 7
          : linkCount >= 1
          ? 4
          : 0,
      maxPoints: 10,
      detail: `${imageCount} image${imageCount === 1 ? '' : 's'} · ${linkCount} link${
        linkCount === 1 ? '' : 's'
      }${hasBadge ? ' · badges detected' : ''}`,
      suggestion: 'Add a live demo link, screenshot, or CI status badge near the top.',
    },
    {
      id: 'community',
      label: 'License & contributing notes',
      passed: hasLicenseOrContributing,
      points: hasLicenseOrContributing ? 10 : 0,
      maxPoints: 10,
      detail: hasLicenseOrContributing
        ? 'License or contribution guidance referenced.'
        : 'No license or contributing details found.',
      suggestion: 'Add License and Contributing sections so visitors know reuse terms.',
    },
    {
      id: 'depth',
      label: 'Substantive depth (150+ words)',
      passed: wordCount >= 150,
      points: wordCount >= 150 ? 10 : wordCount >= 60 ? 5 : 2,
      maxPoints: 10,
      detail: `${wordCount.toLocaleString()} words (excluding code blocks).`,
      suggestion: 'Expand thin docs to at least 150 clear, scannable words.',
    },
  ];

  const score = Math.min(
    100,
    checks.reduce((sum, item) => sum + item.points, 0)
  );

  return {
    score,
    wordCount,
    headingCount,
    codeBlockCount,
    linkCount,
    imageCount,
    hasBadge,
    checks,
    missingSnippet: buildMissingReadmeSnippet(checks),
  };
}

function buildMissingReadmeSnippet(checks: ReadmeCheckItem[]): string {
  const missing = new Set(checks.filter((c) => !c.passed).map((c) => c.id));
  const sections: string[] = [];

  if (missing.has('present') || missing.has('headings')) {
    sections.push('# Project Name\n\nBrief one-line description of the problem this project solves.');
  }
  if (missing.has('install')) {
    sections.push('## Installation\n\n```bash\ngit clone https://github.com/owner/repo.git\ncd repo\nnpm install\n```');
  }
  if (missing.has('usage') || missing.has('code')) {
    sections.push('## Usage\n\n```bash\nnpm run dev\n```\n\nExplain the main workflow or show a quick output example.');
  }
  if (missing.has('visuals')) {
    sections.push('## Demo & Screenshots\n\n- Live demo: [View app](https://example.com)\n- ![App preview](./docs/preview.png)');
  }
  if (missing.has('community')) {
    sections.push('## Contributing\n\nIssues and pull requests are welcome.\n\n## License\n\nMIT');
  }

  return sections.join('\n\n');
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
  }
  return Math.round(sorted[mid] * 10) / 10;
}

export function computeIssuePrTrends(
  items: IssuePrItem[],
  referenceNow: Date = new Date()
): IssuePrSummary {
  const issues = items.filter((i) => !i.isPr);
  const prs = items.filter((i) => i.isPr);

  const openIssues = issues.filter((i) => i.state === 'open').length;
  const closedIssues = issues.filter((i) => i.state === 'closed').length;
  const openPrs = prs.filter((i) => i.state === 'open').length;
  const closedPrs = prs.filter((i) => i.state === 'closed').length;

  const issueCloseHours = issues
    .filter((i) => i.state === 'closed' && i.closedAt)
    .map((i) => (new Date(i.closedAt as string).getTime() - new Date(i.createdAt).getTime()) / 36e5)
    .filter((h) => Number.isFinite(h) && h >= 0);

  const prCloseHours = prs
    .filter((i) => i.state === 'closed' && i.closedAt)
    .map((i) => (new Date(i.closedAt as string).getTime() - new Date(i.createdAt).getTime()) / 36e5)
    .filter((h) => Number.isFinite(h) && h >= 0);

  const staleThresholdMs = referenceNow.getTime() - 30 * 24 * 36e5;
  const staleOpenCount = items.filter(
    (i) => i.state === 'open' && new Date(i.createdAt).getTime() < staleThresholdMs
  ).length;

  // Build 8 rolling weekly buckets ending at referenceNow
  const msPerWeek = 7 * 24 * 36e5;
  const bucketMap = new Map<string, TrendBucket>();
  const bucketKeys: { start: number; end: number; key: string }[] = [];

  for (let i = 7; i >= 0; i--) {
    const end = referenceNow.getTime() - i * msPerWeek;
    const start = end - msPerWeek;
    const labelDate = new Date(start + msPerWeek / 2);
    const key = labelDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    bucketKeys.push({ start, end, key });
    bucketMap.set(key, {
      period: key,
      issuesOpened: 0,
      issuesClosed: 0,
      prsOpened: 0,
      prsClosed: 0,
    });
  }

  const findBucket = (iso: string): TrendBucket | undefined => {
    const ts = new Date(iso).getTime();
    if (!Number.isFinite(ts)) return undefined;
    for (const bk of bucketKeys) {
      if (ts >= bk.start && ts <= bk.end) {
        return bucketMap.get(bk.key);
      }
    }
    return undefined;
  };

  for (const item of items) {
    const openBucket = findBucket(item.createdAt);
    if (openBucket) {
      if (item.isPr) openBucket.prsOpened += 1;
      else openBucket.issuesOpened += 1;
    }
    if (item.closedAt) {
      const closeBucket = findBucket(item.closedAt);
      if (closeBucket) {
        if (item.isPr) closeBucket.prsClosed += 1;
        else closeBucket.issuesClosed += 1;
      }
    }
  }

  const buckets = bucketKeys.map((bk) => bucketMap.get(bk.key) as TrendBucket);

  const recentItems = [...items]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 20);

  return {
    openIssues,
    closedIssues,
    openPrs,
    closedPrs,
    medianIssueCloseHours: computeMedian(issueCloseHours),
    medianPrCloseHours: computeMedian(prCloseHours),
    staleOpenCount,
    buckets,
    recentItems,
  };
}

export function computePortfolioHealth(
  repos: RepoSummary[],
  referenceNow: Date = new Date()
): PortfolioHealth {
  if (repos.length === 0) {
    return {
      totalStars: 0,
      totalForks: 0,
      totalOpenIssues: 0,
      activeLast90Days: 0,
      staleOver1Year: 0,
      originalRepos: 0,
      forkedRepos: 0,
      withDescriptionPct: 0,
      withLicensePct: 0,
      withHomepagePct: 0,
      withTopicsPct: 0,
    };
  }

  const now = referenceNow.getTime();
  const ninetyDaysAgo = now - 90 * 24 * 36e5;
  const oneYearAgo = now - 365 * 24 * 36e5;

  let totalStars = 0;
  let totalForks = 0;
  let totalOpenIssues = 0;
  let activeLast90Days = 0;
  let staleOver1Year = 0;
  let originalRepos = 0;
  let forkedRepos = 0;
  let withDescription = 0;
  let withLicense = 0;
  let withHomepage = 0;
  let withTopics = 0;

  for (const r of repos) {
    totalStars += r.stars;
    totalForks += r.forks;
    totalOpenIssues += r.openIssues;

    const pushed = new Date(r.pushedAt).getTime();
    if (pushed >= ninetyDaysAgo) activeLast90Days += 1;
    if (pushed < oneYearAgo) staleOver1Year += 1;

    if (r.fork) forkedRepos += 1;
    else originalRepos += 1;

    if (r.description && r.description.trim().length > 0) withDescription += 1;
    if (r.license) withLicense += 1;
    if (r.homepage && r.homepage.trim().length > 0) withHomepage += 1;
    if (r.topics.length > 0) withTopics += 1;
  }

  const pct = (n: number) => Math.round((n / repos.length) * 100);

  return {
    totalStars,
    totalForks,
    totalOpenIssues,
    activeLast90Days,
    staleOver1Year,
    originalRepos,
    forkedRepos,
    withDescriptionPct: pct(withDescription),
    withLicensePct: pct(withLicense),
    withHomepagePct: pct(withHomepage),
    withTopicsPct: pct(withTopics),
  };
}

export function computeRepoHealthSignals(
  repo: RepoSummary,
  readmeAudit: ReadmeAudit,
  weeklyCommitsSum: number,
  referenceNow: Date = new Date()
): { signals: RepoHealthSignals[]; healthScore: number } {
  const daysSincePush = Math.max(
    0,
    Math.floor((referenceNow.getTime() - new Date(repo.pushedAt).getTime()) / (24 * 36e5))
  );

  const signals: RepoHealthSignals[] = [
    {
      id: 'activity',
      label: 'Recent commits',
      passed: daysSincePush <= 90,
      value: daysSincePush === 0 ? 'Today' : `${daysSincePush}d ago`,
      note: daysSincePush <= 90 ? 'Actively maintained within 90 days.' : 'No push recorded in over 90 days.',
    },
    {
      id: 'readme',
      label: 'README quality',
      passed: readmeAudit.score >= 70,
      value: `${readmeAudit.score}/100`,
      note: readmeAudit.score >= 70 ? 'Well-structured documentation.' : 'Missing key setup or usage sections.',
    },
    {
      id: 'license',
      label: 'Open-source license',
      passed: Boolean(repo.license),
      value: repo.license ?? 'Missing',
      note: repo.license ? 'Clear reuse permissions set.' : 'Add a LICENSE file to clarify usage rights.',
    },
    {
      id: 'description',
      label: 'Repository description',
      passed: Boolean(repo.description && repo.description.trim().length >= 15),
      value: repo.description ? 'Present' : 'Missing',
      note: repo.description ? 'Explains project scope in search results.' : 'Add a clear one-line summary.',
    },
    {
      id: 'topics',
      label: 'Discovery topics',
      passed: repo.topics.length >= 2,
      value: `${repo.topics.length} topic${repo.topics.length === 1 ? '' : 's'}`,
      note: repo.topics.length >= 2 ? 'Discoverable by stack and category.' : 'Tag 2+ relevant topics.',
    },
    {
      id: 'homepage',
      label: 'Docs or live link',
      passed: Boolean(repo.homepage && repo.homepage.trim().length > 0),
      value: repo.homepage ? 'Linked' : 'Not set',
      note: repo.homepage ? 'External docs or demo linked.' : 'Add a live demo or docs URL.',
    },
    {
      id: 'momentum',
      label: 'Commit cadence',
      passed: weeklyCommitsSum >= 4,
      value: `${weeklyCommitsSum} recent`,
      note: weeklyCommitsSum >= 4 ? 'Steady recent development cadence.' : 'Light commit volume in sample window.',
    },
  ];

  const weights: Record<string, number> = {
    activity: 20,
    readme: 25,
    license: 15,
    description: 10,
    topics: 10,
    homepage: 10,
    momentum: 10,
  };

  const total = signals.reduce((sum, s) => sum + (s.passed ? weights[s.id] ?? 0 : 0), 0);
  return { signals, healthScore: total };
}

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return n.toLocaleString();
}

export function formatDurationHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${hours.toFixed(1).replace(/\.0$/, '')}h`;
  return `${Math.round(hours / 24)}d`;
}

export function formatRelativeDate(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '—';
  const diffDays = Math.floor((Date.now() - ts) / (24 * 36e5));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`;
  return `${Math.floor(diffDays / 365)}y ago`;
}

export function buildMarkdownReport(payload: UserAnalysisPayload | RepoAnalysisPayload): string {
  if (payload.mode === 'repo') {
    const { repo, healthScore, readmeAudit, languages, issuesAndPrs, healthSignals } = payload;
    const topLangs = languages
      .slice(0, 4)
      .map((l) => `${l.name} (${l.percentage}%)`)
      .join(', ');
    const checklist = healthSignals
      .map((s) => `- [${s.passed ? 'x' : ' '}] **${s.label}**: ${s.value} — ${s.note}`)
      .join('\n');

    return `# Repository Health Report: ${repo.fullName}

- **Stars:** ${repo.stars.toLocaleString()} | **Forks:** ${repo.forks.toLocaleString()} | **Open Issues:** ${repo.openIssues.toLocaleString()}
- **Health Checklist Score:** ${healthScore}/100 | **README Audit:** ${readmeAudit.score}/100
- **Languages:** ${topLangs || 'Not detected'}
- **Recent Issues:** ${issuesAndPrs.openIssues} open / ${issuesAndPrs.closedIssues} closed (median close: ${formatDurationHours(
      issuesAndPrs.medianIssueCloseHours
    )})
- **Recent PRs:** ${issuesAndPrs.openPrs} open / ${issuesAndPrs.closedPrs} closed (median close: ${formatDurationHours(
      issuesAndPrs.medianPrCloseHours
    )})

## Health Signals
${checklist}

_Generated by RepoPulse (${new Date(payload.fetchedAt).toISOString().slice(0, 10)})_
`;
  }

  const { profile, portfolioHealth, languages, repos } = payload;
  const topRepos = [...repos]
    .sort((a, b) => b.stars - a.stars)
    .slice(0, 5)
    .map((r) => `- [${r.name}](${r.htmlUrl}) — ${r.stars.toLocaleString()} stars (${r.language ?? 'Unknown'})`)
    .join('\n');
  const topLangs = languages
    .slice(0, 5)
    .map((l) => `${l.name} (${l.percentage}%)`)
    .join(', ');

  return `# GitHub Portfolio Report: @${profile.login}

- **Public Repos:** ${profile.publicRepos} | **Followers:** ${profile.followers.toLocaleString()}
- **Total Stars:** ${portfolioHealth.totalStars.toLocaleString()} | **Total Forks:** ${portfolioHealth.totalForks.toLocaleString()}
- **Active (last 90 days):** ${portfolioHealth.activeLast90Days} | **Stale (>1 year):** ${portfolioHealth.staleOver1Year}
- **Top Languages:** ${topLangs || 'Not detected'}
- **Documentation Coverage:** ${portfolioHealth.withDescriptionPct}% descriptions, ${portfolioHealth.withLicensePct}% licenses, ${portfolioHealth.withHomepagePct}% live links

## Top Repositories
${topRepos || '_No repositories found._'}

_Generated by RepoPulse (${new Date(payload.fetchedAt).toISOString().slice(0, 10)})_
`;
}
