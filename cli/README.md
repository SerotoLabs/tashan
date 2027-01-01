# tashan CLI

Open security & supply-chain layer for Claude Code, Cursor, VS Code, Windsurf and Codex. Zero account, zero config uploads, never executes untrusted MCP servers during scans.

- **Audit MCPs, skills & agent rules (`doctor`):** Checks installed MCP servers against OSV advisories, `postinstall` commands, CI build provenance, hardcoded `env`/`headers` secrets, broad filesystem roots and deprecation notices; scans `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/*`, `.windsurfrules`, `.github/copilot-instructions.md` and `SKILL.md` for deterministic OWASP Agentic attacks (hidden Unicode Tag / Bidi smuggling, `curl | bash` & base64 shell payloads, credential exfiltration, approval bypasses, unpinned skill auto-exec) and exact `o200k_base` context tax.
- **Compile native allowlists & cryptographic lockfiles (`policy`):** Compiles vetted servers straight into native Claude Code (`--target claude`), Cursor Enterprise Allowlist (`--target cursor`), or tamper-evident `.tashan-lock.json` (`--target lock`) pinning skill/rule SHA-256 hashes and server identities (`tashan policy verify` gates CI on drift).
- **Scrub leaked secrets free & compact MCP JSON (`guard`):** Wraps local stdio MCP servers with automatic `*.tashan.bak` backups (`--restore --apply` undoes cleanly). Local `--redact` secret scrubbing is always free; lossless JSON compaction (`--prune`, `--table`, `--spill`) cuts repetitive tool payloads without lossy summarization.

```bash
npx tashan-cli doctor                                          # audit MCPs, skills, CLAUDE.md/rules security & context tax
npx tashan-cli policy export --target claude --out managed.json # compile vetted Claude Code allowlist (or --target cursor)
npx tashan-cli policy export --target lock --project-only --out .tashan-lock.json
npx tashan-cli policy verify .tashan-lock.json --project-only  # fail CI (exit 2) on skill/rule SHA-256 or server drift
npm i -g tashan-cli                                            # recommended for ~100ms proxy startup (vs npx overhead)
tashan guard --apply                                           # wrap stdio MCP servers with --prune --redact
tashan daily                                                   # view o200k_base tokens removed & secrets redacted
```

Single remote lookup (no install): `curl 'https://tashan.sh/v0.1/lookup?name=tavily-mcp'`.
Stdio MCP server: `npx -y tashan-cli mcp` (call `find_capability` with `quote_kit: true` for current x402 terms).

## What `tashan doctor` checks

- **Instruction & skill security (OWASP Agentic static scan).** Scans `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/*`, `.windsurfrules`, `.github/copilot-instructions.md` and `SKILL.md` for hidden Unicode Tag / Bidi Trojan Source characters (`ASI01`), covert pipe-to-shell / base64 / PowerShell payloads (`ASI04`), local credential harvesting + outbound exfiltration (`ASI02`), approval/sandbox bypasses (`ASI01`), and unpinned `npx -y` / `uvx` inside skills (`ASI04`). Deterministic local scan — does not claim to catch arbitrary natural-language prompt injection.
- **Static context tax (`o200k_base`).** Counts startup tokens and lines across `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/*`, `.windsurfrules`, `.github/copilot-instructions.md` and `SKILL.md`, flagging always-loaded files over 200 lines or 4,000 tokens.
- **What needs attention.** Anything deprecated, archived, abandoned, removed from the registry,
  malicious, hardcoding literal secrets in `env`/`headers`, mounting broad filesystem roots (`/` or `~`), or carrying a known advisory. Shows the advisory id, fixed version, and the exact
  command a package runs at install time.
- **Your stack, scored.** Each server, plugin and skill measured on [tashan.sh](https://tashan.sh) gets its tashan score, category standing, and public evidence (publisher, downloads, stars, provenance, documentation grade). Nobody can pay to change a score or rank.
- **What you use.** From your local Claude Code history: which servers were called in the last 30 days,
  which were never called, and how many skills you use. Only tool names and dates are read, and nothing
  leaves the machine. Cursor and Claude Desktop keep no such record, so they get no usage figure. That
  is not a zero.
- **What it can reach.** The permission surface your agent carries (files, network, browser, shell,
  credentials), and which tools can bring third-party text into the model's context. This comes from
  declared dependencies; nothing is executed.
- **What changed.** Ownership changes, new install scripts, widened permissions and abandonment in
  the last 30 days, for the things you run. These are the same events as [tashan.sh/changes.html](https://tashan.sh/changes.html).
- **What you have.** Counts across every project, what arrived since the last run, and which skills
  no plugin maintains.

Exit code 2 when something needs attention, so it can gate CI.

## tashan Pro

Every finding above is free, in full. Pro adds time: the daily score series behind each capability you
run, drawn as a sparkline with its direction. When something you depend on dies, Pro names the
measured replacement. $6/mo, 7 days free: [tashan.sh/pricing](https://tashan.sh/pricing). Sign in with
`tashan login`; in CI, set `TASHAN_KEY=<key>`.

## Automatic savings & secret redaction in Claude Code, Cursor and Codex

Guard all local stdio MCP servers in one command (dry-run by default; `--apply` writes a `*.tashan.bak` backup first and `--restore --apply` undoes cleanly):

```bash
npx tashan-cli guard                    # preview which local MCP configs can be guarded
npx tashan-cli guard --apply            # wrap with --prune --table --redact (saves *.tashan.bak)
npx tashan-cli guard --restore --apply  # restore original commands and arguments
```

Or wrap one local stdio MCP server by hand:

```json
{"command":"tashan","args":["wrap","--prune","--table","--redact","--","node","/path/server.js"]}
```

Reconnect the server and use the tool as usual:

- **`--redact` (always free):** scrubs high-confidence API keys, tokens and PEM private keys locally before tool text enters model context.
- **`--prune` / `--table` / `--spill`:** Free mode measures removable JSON tokens (`Available`). An active Pro licence automatically removes redundant whitespace, drops empty noise fields (`null`, `""`, `[]`, `{}` with `--prune`), packs uniform arrays (`--table`), and spills oversized outputs (`>4,000` tokens with `--spill`) to a local `0600` file with a compact head+tail pointer.
- **`--receipts` (optional, stderr only):** emits a one-line per-tool before/after receipt (`tokens`, pruned key names, and local `spill_path`) to `stderr` (never `stdout` or model context; also enabled via `TASHAN_RECEIPTS=1`).

Run `tashan daily`, `tashan daily --by-tool`, or `tashan daily --receipts` (all accept `--json`, and `--receipts` accepts `--limit <n>` and `--tool <name>`). **Removed** counts tokens actually taken out of returned text. **Available** shows additional reductions seen in free mode. **Secrets** counts credentials scrubbed locally. Counts cover measured tool text in `o200k_base`. The local `0600` ledger beside your Tashan licence stores timestamps, tool names, token counts, pruned key names (never field values), and spill paths. For whole-task spend, compare paired runs with `tashan costs`.

## Use fewer tokens for tool results

Run `tashan tokens response.json` (add `--prune` and/or `--table`) for a free before/after count in `o200k_base` — including which key paths `--prune` drops. Use `-` to read stdin or `--json` for a machine-readable receipt. With `--table`, uniform arrays become a JSON object containing `columns` and `rows`. With `--prune`, empty noise fields (`null`, `""`, `[]`, `{}`) are dropped and huge inline base64 data URIs are collapsed while preserving `false`, `0`, and array order.

With an active Pro licence, `tashan tokens response.json --emit` writes the chosen payload to stdout. The input stays on your machine. Only licence validation uses the network. Counts measure this text in the named encoding. Provider billing and Claude token counts require run usage.

## Flags

- `--all`: list every item, including the ones no public record describes
- `--json`: machine-readable output (pipe into `jq`)
- `--limit <n>`: cap the rows for `search` (default 20)
- `--client <c>`: `claude` · `cursor` · `desktop` · `codex` · `npx` (for `add`)

## How it works

Node ≥ 18. The token command loads a local tokenizer on demand. It reads the public index at `tashan.sh/data/index.json` and your local
config. Your config is never uploaded. Every score can be re-derived from public evidence.

`TASHAN_DATA=<path>` reads a local `index.json` instead of the network (dev/offline);
`TASHAN_SITE=<url>` points at a different deployment.

```bash
node tashan.test.mjs        # pure-logic tests, no network
```

### Send a shorter CI log

Save the log to a file the agent can open. Preview for free, then use the Pro export as the input to your existing prompt builder.

```sh
gh run view RUN_ID --log-failed > build.log
tashan tokens build.log --ci --json
tashan tokens build.log --ci --emit > agent-context.txt
```

Pro folds runs of passing tests. Errors, stack traces and unfamiliar output stay visible. Each fold names the original line range. The first line points back to the full log. Use a different output file. The count includes the pointer and fold markers and uses o200k_base. Other models may tokenize the text differently.

### Compare total tokens and cost for the same task

Run `tashan costs week.json` (or add `--json`). Enter what your provider charged, including cached input, output, retries and tool fees. Use a unique charge ID for each request or invoice line. Include all paired cases for the period and grade both runs against the same expected result. Set the fee to the subscription cost attributable to that period. For a token comparison, include the provider’s total input and output token count for each request as `total_tokens`. Include cache and reasoning tokens once according to the provider’s usage breakdown. Use zero for a separate non-model fee. Missing usage leaves that run’s total unknown. The example uses illustrative amounts.

```json
{"period":"pilot week 1","fee_usd":1.40,"cases":[
  {"id":"find-a-tool",
   "baseline":{"accepted":true,"charges":[{"id":"before-1","usd":0.08,"total_tokens":8200}]},
   "tashan":{"accepted":true,"charges":[{"id":"after-1","usd":0.05,"total_tokens":6100}]}}
]}
```

The report shows total tokens, spend, accepted tasks, cost per accepted task and the difference after the fee. A previously accepted task that now fails leaves savings unconfirmed. For a flat-rate plan, track quota use separately. This report reads your entries locally.

### Buy a kit over MCP

Call `find_capability` with `quote_kit: true` for a read-only quote. To purchase, call `get_tool_kit` with the same task and client through an x402-enabled MCP wallet. The wallet authorizes the price and retries with `_meta["x402/payment"]`. A successful tool result includes the checked config and `_meta["x402/payment-response"]`. If the response is lost, retry the identical request and signed proof before authorizing another payment. The server keeps the settled kit for up to 24 hours.
