# Best MCP servers for Claude Code (2026)

Canonical: https://tashan.sh/learn/best-mcp-servers-for-claude-code
Measured: 2026-12-18
Source: tashan (https://tashan.sh)

> **Quick answer.** The most widely adopted and actively maintained MCP servers for Claude Code right now, by measured tashan score (upkeep + freshness, gated by real adoption): **context7**, **chrome-devtools**, and **filesystem** lead. The full ranked list below updates from public evidence — not stars, not sponsorships.

## Which MCP servers are most widely adopted and actively maintained for Claude Code?

Ranked by tashan's tashan score — computed from npm downloads, release cadence, and repository health. Open any row for the full dossier.

| # | Capability | tashan score | Verdict | Adoption |
| --- | --- | --- | --- | --- |
| 1 | filesystem | 98.0 | thin | 1.4M/wk |
| 2 | memory | 97.0 | — | 240k/wk |
| 3 | @upstash/context7 | 97.0 | deep | 1.8M/wk |
| 4 | @supabase/mcp-server-supabase | 96.0 | solid | 139k/wk |
| 5 | sequential-thinking | 94.0 | — | 177k/wk |
| 6 | everything | 92.0 | — | 329k/wk |
| 7 | firecrawl | 91.0 | solid | 73k/wk |
| 8 | chrome-devtools | 88.0 | deep | 3.3M/wk |
| 9 | hostinger-api | 88.0 | deep | 214k/wk |
| 10 | figma-console | 87.0 | deep | 39k/wk |
| 11 | @wonderwhy-er/desktop-commander | 87.0 | solid | 1.1M/wk |
| 12 | @notionhq/notion-mcp-server | 86.0 | deep | 279k/wk |

## Why rank by tashan score instead of GitHub stars?

Stars measure visibility, not fitness. A server can be starred and abandoned. tashan's tashan score blends how actively a server is **maintained** and how **fresh** it is, gated by real **adoption** — and flags single-maintainer and archived risks. See the methodology.

## FAQ

### How do I install one of these?

Open its page and copy the per-client snippet — Claude Code, Cursor, Claude Desktop, or Codex. Most are `claude mcp add <name> -- npx -y <pkg>`.

### Is this list sponsored?

No. The order is computed from public signal — downloads, release cadence and repository health — and there is no paid placement in it.
