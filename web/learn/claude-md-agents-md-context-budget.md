# Audit CLAUDE.md and AGENTS.md token bloat

Canonical: https://tashan.sh/learn/claude-md-agents-md-context-budget
Measured: 2026-12-08
Source: tashan (https://tashan.sh)

> **Quick answer.** Every line in `CLAUDE.md`, `AGENTS.md`, `.cursorrules` and `alwaysApply` Cursor rules is paid on every coding turn before you type a prompt. Run `npx tashan-cli doctor` in any repo to measure exact `o200k_base` startup tokens and flag always-loaded files over 200 lines or 4,000 tokens.

## Why does bloated agent prose hurt both cost and accuracy?

Unstructured instruction files grow every time a bug happens, until thousands of tokens of stale prose sit in every session’s system prompt.

Rules that restate types, formatting or CI invariants burn input tokens on every turn and compete with actual task context. Moving enforceable rules into linters and unit tests cuts token tax to zero.

## How do I measure my repo&rsquo;s static prompt tax in one command?

Run `tashan doctor` at the root of any repository (works even with zero MCP servers):

```
npx tashan-cli@latest doctor
npx tashan-cli@latest doctor --json
```

tashan scans `CLAUDE.md`, `CLAUDE.local.md`, `~/.claude/CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/*.mdc` (separating `alwaysApply` from glob-scoped rules), `.github/copilot-instructions.md` and local `SKILL.md` files locally in `o200k_base`.

## What should stay in CLAUDE.md vs move into code or skills?

Classify every paragraph into three buckets: (1) restates code or types → delete it; (2) mechanically checkable → turn it into a test, schema or lint; (3) irreducible judgment call → keep concise or move into an on-demand `SKILL.md`.

Pair static pruning with runtime MCP compaction (`npm i -g tashan-cli && tashan guard --apply`) and [measure both halves](https://tashan.sh/learn/reduce-claude-code-mcp-token-usage).

## FAQ

### Does tashan upload my CLAUDE.md or AGENTS.md?

No. Static context measurement runs 100% locally in Node using o200k_base; nothing is uploaded.

### Does tashan distinguish glob-scoped Cursor rules from always-loaded ones?

Yes. .cursor/rules/*.mdc files with alwaysApply: false or scoped globs are counted as on-demand, not startup tax.

### Is the static context audit free?

Yes. Context-tax auditing, security checks and local --redact secret scrubbing are always free.
