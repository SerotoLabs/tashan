# Audit mcp.json and skills in GitHub Actions

Canonical: https://tashan.sh/learn/audit-mcp-servers-in-github-actions-ci
Measured: 2026-12-12
Source: tashan (https://tashan.sh)

> **Quick answer.** Add `uses: SerotoLabs/tashan@v0.4.1` to any GitHub Actions workflow to audit `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.claude/skills` and `CLAUDE.md` context tax on every PR.

## What is the minimal 5-line workflow?

Drop this step into `.github/workflows/mcp-audit.yml` (with `pull-requests: write` if you want a sticky PR comment):

```
- uses: SerotoLabs/tashan@v0.4.1
  with:
    fail-on: alert   # none | alert | warn
    comment: true
```

Every PR gets one updated summary table listing OSV advisories, literal `postinstall` commands, deprecation notices and startup context tokens.

## Why gate MCP config edits in pull requests?

Across 7,417 scanned npm MCP packages in tashan’s index, 378 run install-time lifecycle hooks on `npx -y`. One unreviewed edit to `.mcp.json` runs automatically on every teammate’s laptop.

Read the [nightly supply-chain watch](https://tashan.sh/learn/mcp-supply-chain-watch) or [see all Action inputs and outputs](https://tashan.sh/start.html#ci).

## FAQ

### Does the GitHub Action upload repository secrets or env vars?

No. It parses configs locally on the GitHub runner and queries only public package identifiers.

### Is the GitHub Action free for private repositories?

Yes. Security checks, static context-tax measurement and PR gating are free with no account required.
