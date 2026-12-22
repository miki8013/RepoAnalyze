export type AnalysisMode = 'user' | 'repo';

export type DataSource = 'live' | 'cache' | 'sample';

export interface RateLimitInfo {
  remaining: number | null;
  limit: number | null;
  resetAt: string | null;
}

export interface GitHubUserProfile {
  login: string;
  name: string | null;
  avatarUrl: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  blog: string | null;
  htmlUrl: string;
  publicRepos: number;
  followers: number;
  following: number;
  createdAt: string;
  twitterUsername: string | null;
}

export interface RepoSummary {
  id: number;
  name: string;
  fullName: string;
  description: string | null;
  htmlUrl: string;
  homepage: string | null;
  language: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  watchers: number;
  sizeKb: number;
  topics: string[];
  license: string | null;
  archived: boolean;
  fork: boolean;
  defaultBranch: string;
  createdAt: string;
  updatedAt: string;
  pushedAt: string;
}

export interface WeeklyActivityPoint {
  weekLabel: string;
  weekStart: string;
  commits: number;
}

export interface IssuePrItem {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  isPr: boolean;
  merged: boolean;
  author: string;
  htmlUrl: string;
  createdAt: string;
  closedAt: string | null;
  comments: number;
  labels: string[];
}

export interface LanguageSlice {
  name: string;
  value: number;
  percentage: number;
  color: string;
}

export interface ReadmeCheckItem {
  id: string;
  label: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  detail: string;
  suggestion: string;
}

export interface ReadmeAudit {
  score: number;
  wordCount: number;
  headingCount: number;
  codeBlockCount: number;
  linkCount: number;
  imageCount: number;
  hasBadge: boolean;
  checks: ReadmeCheckItem[];
  missingSnippet: string;
}

export interface TrendBucket {
  period: string;
  issuesOpened: number;
  issuesClosed: number;
  prsOpened: number;
  prsClosed: number;
}

export interface IssuePrSummary {
  openIssues: number;
  closedIssues: number;
  openPrs: number;
  closedPrs: number;
  medianIssueCloseHours: number | null;
  medianPrCloseHours: number | null;
  staleOpenCount: number;
  buckets: TrendBucket[];
  recentItems: IssuePrItem[];
}

export interface PortfolioHealth {
  totalStars: number;
  totalForks: number;
  totalOpenIssues: number;
  activeLast90Days: number;
  staleOver1Year: number;
  originalRepos: number;
  forkedRepos: number;
  withDescriptionPct: number;
  withLicensePct: number;
  withHomepagePct: number;
  withTopicsPct: number;
}

export interface RepoHealthSignals {
  id: string;
  label: string;
  passed: boolean;
  value: string;
  note: string;
}

export interface UserAnalysisPayload {
  mode: 'user';
  source: DataSource;
  notice?: string;
  fetchedAt: string;
  rateLimit: RateLimitInfo;
  profile: GitHubUserProfile;
  repos: RepoSummary[];
  weeklyActivity: WeeklyActivityPoint[];
  languages: LanguageSlice[];
  portfolioHealth: PortfolioHealth;
  recentEventsSummary: {
    pushEvents: number;
    prEvents: number;
    issueEvents: number;
    reviewEvents: number;
  };
}

export interface RepoAnalysisPayload {
  mode: 'repo';
  source: DataSource;
  notice?: string;
  fetchedAt: string;
  rateLimit: RateLimitInfo;
  repo: RepoSummary;
  owner: {
    login: string;
    avatarUrl: string;
    htmlUrl: string;
    type: string;
  };
  contributorsCount: number | null;
  weeklyCommits: WeeklyActivityPoint[];
  commitsSourceNote: string;
  languages: LanguageSlice[];
  issuesAndPrs: IssuePrSummary;
  readmeRaw: string | null;
  readmeAudit: ReadmeAudit;
  healthSignals: RepoHealthSignals[];
  healthScore: number;
}

export type AnalysisPayload = UserAnalysisPayload | RepoAnalysisPayload;

export interface SavedLookup {
  key: string;
  mode: AnalysisMode;
  label: string;
  subtitle: string;
  visitedAt: string;
}
