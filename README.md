# RepoPulse — GitHub Health & Portfolio Analyzer

RepoPulse is a full-stack web application that analyzes any public GitHub user profile or repository via the GitHub REST API. Paste a username, `owner/repo`, or `github.com` URL to inspect commit activity, language distribution, issue and pull request velocity, and an itemized README quality audit.

## Features

- **Portfolio & Repository Modes** — Analyze an entire public GitHub account (sortable/filterable repo table, documentation completeness, aggregate stars and forks) or drill into any single repository for a full health audit.
- **Commit Activity Charts** — Visualize weekly commit volume for repositories and recent public push activity for user profiles using responsive area charts.
- **Language Breakdown** — Proportional bar and donut chart showing source-code share by bytes (for repositories) or weighted size (across portfolios).
- **Issue & Pull Request Trends** — Tracks opened vs. closed counts, median close/merge time, and stale open items (>30 days), automatically switching to a 7-day daily view for high-velocity repositories.
- **README Quality Audit** — Transparent 100-point rubric checking structure, install commands, usage examples, code blocks, links/visuals, licensing, and depth, with a safe Markdown preview and copyable starter template for missing sections.
- **Portable Reports & Local History** — Copy a Markdown health summary straight into a README or PR, export structured JSON, switch between light and dark themes, and jump back to recently analyzed targets saved in your browser.
- **Resilient Caching & Input Safety** — Backend proxy caches responses in memory for 10 minutes, validates usernames/repos/URLs strictly, and renders Markdown previews through a custom React parser without raw HTML injection.

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons
- **Backend:** Express, Vite middleware (dev), Node.js
- **Testing:** `node:test` with `tsx`

## Installation

Prerequisites: Node.js 20+ (or 22+ recommended) and npm.

```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
npm install
```

## Usage

Start the development server (Express API proxy + Vite frontend on port 3000):

```bash
npm run dev
```

Open `http://localhost:3000` in your browser and enter any public GitHub target:

- Username: `sindresorhus`
- Repository: `vitejs/vite`
- Full URL: `https://github.com/facebook/react`

You can also link directly to a target using a query parameter:

```text
http://localhost:3000/?target=vitejs/vite
```

Build and type-check for production:

```bash
npm run build
npm run lint
```

## Running Tests

Unit tests cover target parsing, URL sanitization, language breakdown math, README rubric scoring, issue/PR trend aggregation, portfolio health metrics, and safe Markdown parsing:

```bash
npx --yes tsx --test src/utils/githubAnalysis.test.ts src/utils/safeMarkdown.test.ts
```

## Project Structure

```text
├── server.ts                  # Express proxy for api.github.com with TTL cache
├── src/
│   ├── App.tsx                # Main dashboard shell, sidebar, search, theme toggle
│   ├── components/            # Charts, README audit, safe Markdown, repo table
│   ├── types/github.ts        # Shared TypeScript interfaces
│   └── utils/                 # Pure analysis logic, safe parser, tests, fallback snapshots
└── index.html                 # App entry point and fonts
```

## API Rate Limit Note

RepoPulse fetches live public data from GitHub without requiring authentication. Unauthenticated GitHub API requests are limited to **60 requests/hour per IP address**; responses are cached in memory for 10 minutes to minimize calls, and a clearly labeled sample snapshot is shown if the rate limit is temporarily reached.

## Contributing

Issues and pull requests are welcome. Please keep pure analysis functions decoupled in `src/utils/` and run the unit test suite and `npm run lint` before submitting changes.

## License

MIT
