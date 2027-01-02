# tashan

Open security & supply-chain layer for Claude Code, Cursor, Orca, VS Code, Windsurf and Codex. Zero account, zero config uploads, never executes untrusted MCP servers during scans.

1. **Audit MCP servers, skills & agent rules (`doctor`):** Checks installed MCP servers against OSV advisories, `postinstall` commands, CI build provenance, hardcoded `env`/`headers` secrets, broad `filesystem` roots and deprecation notices; scans `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/*`, `.windsurfrules`, `.github/copilot-instructions.md` and `SKILL.md` for deterministic OWASP Agentic attacks (`ASI01` Unicode Tag / Bidi smuggling & approval bypasses, `ASI02` credential exfiltration, `ASI04` pipe-to-shell / unpinned skill auto-exec) plus exact `o200k_base` context tax.
2. **Compile verified Claude Code policies & cryptographic lockfiles (`policy`):** Compiles vetted servers into strict single-key Claude Code `managed-settings.json` (`allowedMcpServers` / `deniedMcpServers`, verified against real Claude Code v2.1.358) and tamper-evident `.tashan-lock.json` lockfiles pinning SHA-256 hashes of instruction/skill files and MCP server identities.
3. **Scrub leaked secrets free & cut MCP JSON token overhead (`guard`):** Wraps local stdio MCP servers with automatic `*.tashan.bak` backups (reversible via `--restore --apply`). Local secret redaction (`--redact`) is always free before model context (it does not rewrite upstream server logs or client session transcripts on disk); deterministic JSON compaction (`--prune`, `--table`, `--spill`) trims repetitive JSON responses without lossy summarization.

```sh
# 1. Audit MCP servers, SKILL.md, CLAUDE.md/rules security & context tax locally
npx tashan-cli doctor

# 2. Export verified Claude Code managed-settings.json or cryptographic .tashan-lock.json
npx tashan-cli policy export --target claude --out managed-settings.json
npx tashan-cli policy export --target lock --project-only --out .tashan-lock.json
npx tashan-cli policy verify .tashan-lock.json --project-only

# 3. Install globally for ~100ms proxy startup, preview & guard local stdio MCP servers
npm i -g tashan-cli
tashan guard            # dry-run preview
tashan guard --apply    # wraps with --prune --table --redact (saves *.tashan.bak)
tashan daily            # inspect o200k_base tokens, per-tool rollup (--by-tool) & call receipts (--receipts)
```

## Measured token results (reproducible)

Lossless JSON compaction helps on multi-row and indented/nullable payloads, and saves **0%** on single-record objects or dense non-tabular JSON. Measure your own payloads free before subscribing (`tashan tokens response.json --prune --table`), or compare paired runs with `tashan costs`.

| Benchmark | Original | Compacted | Delta | Raw data |
|---|---:|---:|---:|---|
| 60-row Git JSON lookup (`gpt-4.1-mini`) | 3,958 tok | 2,894 tok | **-26.9%** | [`mcp-cost-study.json`](web/assets/mcp-cost-study.json) |
| 3-turn agent Git task (`gpt-4.1-mini`) | `$0.00231` | `$0.00177` | **-23.6%** (identical answer) | [`mcp-agent-cost-study.json`](web/assets/mcp-agent-cost-study.json) |
| 20 search results, indented (`o200k_base`) | 676 tok | 270 tok | **-60.1%** | [`mcp-prune-study.json`](web/assets/mcp-prune-study.json) |
| 20 search results, minified (`o200k_base`) | 431 tok | 270 tok | **-37.4%** | [`mcp-prune-study.json`](web/assets/mcp-prune-study.json) |

## Audit pull requests in GitHub Actions

```yaml
- uses: SerotoLabs/tashan@v0.5.1   # or pin to a full commit SHA
  with:
    fail-on: alert   # none | alert | warn
    comment: true
    # lockfile: .tashan-lock.json           # optional SHA-256 drift check on rules, skills & MCPs
    # allowlist: .tashan-allowlist.json     # optional expiring exceptions (YYYY-MM-DD)
```

Checks `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/*`, `.windsurfrules`, and `SKILL.md` locally on the runner — including OWASP Agentic static patterns, hardcoded literal secrets in `env`, overly broad `filesystem` roots, OSV advisories (server package only, not transitive dependencies), install scripts and deprecation notices. Only package identifiers are queried against the public index; env vars and secrets never leave the runner.

## Free vs Pro

- **Always free (no account):** `tashan doctor`, OWASP Agentic rules/skills scanner, `tashan policy export/verify` (Claude Code `managed-settings.json` & `.tashan-lock.json`), static context-tax audit, OSV advisories & fixed versions, literal `postinstall` script inspection, CI provenance & permission surfaces, local secret redaction (`--redact`), `tashan tokens` preview, GitHub Action PR auditor, the Orca plugin, and the public index & HTTP API.
- **tashan Pro (`$6/mo` or `$50/yr`, 7-day trial):** Live JSON payload compaction (`--prune`, `--table`, `--spill`), daily score history, and ranked replacements for deprecated/dying servers. Nobody can pay to change a score, rank, or listing.

## Agent API, MCP, Orca & x402

| Surface | Entry point |
|---|---|
| Single package lookup (free, keyless) | `GET https://tashan.sh/v0.1/lookup?name=tavily-mcp` |
| Search ranked capabilities (free) | `GET https://tashan.sh/v0.1/search?q=database&limit=5` |
| Audit a config or request a task shortlist | `POST /v0.1/audit`, `POST /v0.1/kit` |
| Local stdio MCP server | `npx -y tashan-cli mcp` |
| Orca IDE Plugin (free, MIT) | [`SerotoLabs/tashan-orca-plugin`](https://github.com/SerotoLabs/tashan-orca-plugin) |
| Install as Agent Skill | `npx skills add SerotoLabs/tashan` |
| Install as Claude Code Plugin | `/plugin marketplace add SerotoLabs/tashan` → `/plugin install tashan@tashan` |
| Machine discovery & plain-markdown twins | [`/llms.txt`](https://tashan.sh/llms.txt), [`/openapi.json`](https://tashan.sh/openapi.json), [`/.well-known/x402`](https://tashan.sh/.well-known/x402), `/capability/<slug>.md`, `/learn/<slug>.md` |

The CLI, stdio MCP server and Claude plugin ship under MIT. Published measurements carry CC BY 4.0. See [LICENSE](LICENSE).

## Run and maintain

```sh
python3 pipeline/serve.py 4173     # preview the committed site
bash tests/run.sh                 # verify the site, API, CLI and claim contracts
python3 pipeline/run.py --list     # inspect the nightly stages
```

The [daily workflow](.github/workflows/daily.yml) ingests npm, GitHub, OSV and the MCP registry nightly, exports static data, verifies publication and submits changed URLs via IndexNow. Methodology and known scope limits live at [tashan.sh/methodology](https://tashan.sh/methodology).
