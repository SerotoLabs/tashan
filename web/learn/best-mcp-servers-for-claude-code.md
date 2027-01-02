# Best MCP servers for Claude Code (2026)

Canonical: https://tashan.sh/learn/best-mcp-servers-for-claude-code
Measured: 2027-01-02
Source: tashan (https://tashan.sh)

> **Quick answer.** The most widely adopted and actively maintained MCP servers for Claude Code right now, by measured tashan score (upkeep + freshness, gated by real adoption): **context7**, **chrome-devtools**, and **filesystem** lead. The full ranked list below updates from public evidence — not stars, not sponsorships.

## Which MCP servers are most widely adopted and actively maintained for Claude Code?

Ranked by tashan's tashan score — computed from npm downloads, release cadence, and repository health. Open any row for the full dossier.

| # | Capability | tashan score | Verdict | Adoption |
| --- | --- | --- | --- | --- |
| 1 | @supabase/mcp-server-supabase | 98.0 | solid | 190k/wk |
| 2 | @upstash/context7 | 98.0 | deep | 1.1M/wk |
| 3 | filesystem | 96.0 | thin | 1.4M/wk |
| 4 | memory | 95.0 | — | 240k/wk |
| 5 | firecrawl | 93.0 | solid | 110k/wk |
| 6 | everything | 92.0 | — | 309k/wk |
| 7 | sequential-thinking | 91.0 | — | 177k/wk |
| 8 | @notionhq/notion-mcp-server | 91.0 | deep | 410k/wk |
| 9 | chrome-devtools | 88.0 | deep | 2.5M/wk |
| 10 | kubernetes-mcp-server | 86.0 | solid | 62k/wk |
| 11 | @bytebase/dbhub | 86.0 | solid | 1.0M/wk |
| 12 | @lovable.dev/mcp-js | 86.0 | — | 889k/wk |

## Why rank by tashan score instead of GitHub stars?

Stars measure visibility, not fitness. A server can be starred and abandoned. tashan's tashan score blends how actively a server is **maintained** and how **fresh** it is, gated by real **adoption** — and flags single-maintainer and archived risks. See the methodology.

## FAQ

### How do I install one of these?

Open its page and copy the per-client snippet — Claude Code, Cursor, Claude Desktop, or Codex. Most are `claude mcp add <name> -- npx -y <pkg>`.

### Is this list sponsored?

No. The order is computed from public signal — downloads, release cadence and repository health — and there is no paid placement in it.
