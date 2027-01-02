# Alternatives to deprecated official MCP servers

Canonical: https://tashan.sh/learn/deprecated-official-mcp-server-alternatives
Measured: 2027-01-02
Source: tashan (https://tashan.sh)

> **Quick answer.** npm currently marks **6** official reference packages (`@modelcontextprotocol/server-brave-search`, `@modelcontextprotocol/server-gdrive`, `@modelcontextprotocol/server-github`, `@modelcontextprotocol/server-postgres`, `@modelcontextprotocol/server-puppeteer`, `@modelcontextprotocol/server-slack`) as unsupported. Below are actively maintained replacements from tashan’s nightly index, ranked by public adoption, upkeep and clean advisory scans — never sponsorships.

## Which actively maintained servers replace the deprecated reference packages?

| Workload | Top active servers (tashan score) |
| --- | --- |
| Database (replaces server-postgres / server-sqlite) | @supabase/mcp-server-supabase (98), @bytebase/dbhub (86), mongodb-mcp-server (85) |
| Dev Tools & CI (replaces server-github / server-gitlab) | everything (92), @modelcontextprotocol/inspector (86), pdf (85) |
| Web Search (replaces server-brave-search) | exa-mcp-server (85), @perplexity-ai/mcp-server (82), @brave/brave-search-mcp-server (79) |

Every row above excludes deprecated, archived and OSV-malicious packages and updates nightly. See the full [deprecated list](https://tashan.sh/learn/official-mcp-servers-deprecated).

## How do I catch deprecated MCP servers already in my configs?

Audit Claude Code, Cursor, VS Code and Windsurf configs locally in one command:

```
npx tashan-cli@latest doctor
```

`doctor` flags deprecated packages with exit code 2 so you can catch them in CI too via [SerotoLabs/tashan@v0.4.1](https://tashan.sh/start.html#ci).

## FAQ

### Are any replacements paid placements?

No. Nobody can pay to change a score, rank or listing on tashan.sh.

### How often are these alternatives refreshed?

Every night from live npm, GitHub, OSV and MCP Registry signals.
