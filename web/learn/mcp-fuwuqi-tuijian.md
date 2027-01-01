# How to compare MCP server upkeep and adoption

Canonical: https://tashan.sh/learn/mcp-fuwuqi-tuijian
Measured: 2027-01-01
Source: tashan (https://tashan.sh)

> **Quick answer.** Start with the work you need to do. Compare the candidate servers’ recent releases, measured use and known advisories, then inspect the installation instructions for your host.

## Which packages can I compare?

| # | Capability | tashan score | Verdict | Adoption |
| --- | --- | --- | --- | --- |
| 1 | @supabase/mcp-server-supabase | 98.0 | solid | 190k/wk |
| 2 | @upstash/context7 | 98.0 | deep | 1.1M/wk |
| 3 | filesystem | 96.0 | thin | 1.4M/wk |
| 4 | memory | 96.0 | — | 240k/wk |
| 5 | firecrawl | 93.0 | solid | 110k/wk |
| 6 | sequential-thinking | 92.0 | — | 177k/wk |
| 7 | everything | 92.0 | — | 309k/wk |
| 8 | @notionhq/notion-mcp-server | 91.0 | deep | 410k/wk |
| 9 | chrome-devtools | 89.0 | deep | 3.7M/wk |
| 10 | kubernetes-mcp-server | 86.0 | solid | 62k/wk |
| 11 | @bytebase/dbhub | 86.0 | solid | 1.0M/wk |
| 12 | @lovable.dev/mcp-js | 86.0 | — | 889k/wk |

## What should I verify before installation?

Open the package dossier. Check its source, supported client, release date and advisory evidence for the version you plan to install.

## FAQ

### How are packages ordered?

The Tashan score uses public evidence about upkeep, freshness and adoption. The methodology documents its inputs.
