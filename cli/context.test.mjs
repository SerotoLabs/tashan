// Pure-logic tests for cli/context.mjs (static context-tax audit).
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  discoverContextFiles,
  analyzeContext,
  measureContext,
  renderContextSummary,
  LINE_BUDGET,
} from "./context.mjs";

const root = mkdtempSync(join(tmpdir(), "tashan-context-test-"));
const home = join(root, "home");
const repo = join(root, "repo");
mkdirSync(join(home, ".claude"), { recursive: true });
mkdirSync(join(repo, ".cursor", "rules"), { recursive: true });
mkdirSync(join(repo, ".claude", "skills", "deploy"), { recursive: true });

try {
  // Oversized CLAUDE.md (> 200 lines)
  const bigClaude = Array.from({ length: LINE_BUDGET + 25 }, (_, i) => `Rule ${i + 1}: keep things tidy.`).join("\n") + "\n";
  writeFileSync(join(repo, "CLAUDE.md"), bigClaude);
  writeFileSync(join(repo, "AGENTS.md"), "# Agents\nShort guide.\n");
  writeFileSync(join(home, ".claude", "CLAUDE.md"), "# Global\nBe concise.\n");
  // Scoped cursor rule (not always-loaded) + alwaysApply cursor rule
  writeFileSync(join(repo, ".cursor", "rules", "scoped.mdc"), "---\nglobs: \"*.ts\"\nalwaysApply: false\n---\nOnly for TS.\n");
  writeFileSync(join(repo, ".cursor", "rules", "always.mdc"), "---\nalwaysApply: true\n---\nAlways active rule.\n");
  // On-demand skill
  writeFileSync(join(repo, ".claude", "skills", "deploy", "SKILL.md"), "---\nname: deploy\n---\nDeploy steps.\n");

  const found = discoverContextFiles(repo, home);
  assert.equal(found.length, 6, `expected 6 context files, got ${found.length}`);

  const ctx = await measureContext(repo, home);
  assert.ok(ctx, "measureContext should return an object");
  assert.equal(ctx.encoding, "o200k_base");
  assert.equal(ctx.startup_files.length, 4, "CLAUDE.md + AGENTS.md + ~/.claude/CLAUDE.md + always.mdc");
  assert.equal(ctx.on_demand_files.length, 2, "scoped.mdc + deploy/SKILL.md");
  assert.ok(ctx.startup_tokens > 1000, `expected >1000 startup tokens, got ${ctx.startup_tokens}`);
  assert.ok(ctx.warnings.some((w) => w.file === "CLAUDE.md" && w.message.includes(">200 lines")),
    "should warn on CLAUDE.md > 200 lines");

  // Deduplication when cwd === home
  const dedup = discoverContextFiles(home, home);
  assert.equal(dedup.length, 1, "should deduplicate ~/.claude/CLAUDE.md when cwd === home");

  // Rendering check
  const rendered = renderContextSummary(ctx);
  assert.ok(rendered.includes("context"), "renders context header");
  assert.ok(rendered.includes("CLAUDE.md"), "renders CLAUDE.md row");
  assert.ok(rendered.includes("o200k_base"), "names tokenizer encoding");

  // Empty directory returns null
  const emptyDir = join(root, "empty");
  mkdirSync(emptyDir, { recursive: true });
  assert.equal(await measureContext(emptyDir, emptyDir), null);

  console.log("context.test.mjs: all checks passed");
} finally {
  rmSync(root, { recursive: true, force: true });
}
