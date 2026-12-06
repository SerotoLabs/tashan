// tashan context — static prompt-tax audit for agent instruction files.
//
// Measures the exact o200k_base token overhead loaded into every coding session from
// CLAUDE.md, AGENTS.md, .cursorrules, .cursor/rules/*, .github/copilot-instructions.md,
// and local SKILL.md files. Runs 100% locally; nothing is uploaded.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative, resolve } from "node:path";

const PLAIN_TEXT = { disallowedSpecial: new Set(), allowedSpecial: new Set() };
export const LINE_BUDGET = 200;          // Anthropic's published CLAUDE.md ceiling
export const FILE_TOKEN_BUDGET = 4000;   // single always-loaded file warning threshold
export const TOTAL_TOKEN_BUDGET = 5000;  // total always-loaded startup tax threshold
export const SKILL_LINE_BUDGET = 300;    // single SKILL.md size warning threshold

function lineCount(text) {
  if (!text) return 0;
  return text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
}

function cursorRuleLoad(text) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!fm) return "startup";
  const body = fm[1];
  if (/^\s*alwaysApply\s*:\s*false\b/im.test(body)) return "scoped";
  if (/^\s*globs\s*:\s*\S+/im.test(body) && !/^\s*alwaysApply\s*:\s*true\b/im.test(body)) return "scoped";
  return "startup";
}

function displayPath(filePath, cwd, home) {
  const relCwd = relative(cwd, filePath);
  if (relCwd && !relCwd.startsWith("..") && !relCwd.startsWith("/")) return relCwd;
  const relHome = relative(home, filePath);
  if (relHome && !relHome.startsWith("..") && !relHome.startsWith("/")) return "~/" + relHome;
  return filePath;
}

/** Discover instruction and skill files in cwd + home, deduplicated by resolved path. */
export function discoverContextFiles(cwd = process.cwd(), home = homedir(), deps = {}) {
  const exists = deps.exists || existsSync;
  const list = deps.list || readdirSync;
  const seen = new Set();
  const out = [];

  const push = (path, scope, kind, load = "startup") => {
    const abs = resolve(path);
    if (seen.has(abs) || !exists(abs)) return;
    seen.add(abs);
    out.push({ path: abs, label: displayPath(abs, cwd, home), scope, kind, load });
  };

  // Project-scoped always-loaded instruction files
  push(join(cwd, "CLAUDE.md"), "project", "claude");
  push(join(cwd, "CLAUDE.local.md"), "project", "claude");
  push(join(cwd, ".claude", "CLAUDE.md"), "project", "claude");
  push(join(cwd, "AGENTS.md"), "project", "agents");
  push(join(cwd, "AGENTS.override.md"), "project", "agents");
  push(join(cwd, ".cursorrules"), "project", "cursor");
  push(join(cwd, ".github", "copilot-instructions.md"), "project", "copilot");

  // User-scoped global CLAUDE.md
  push(join(home, ".claude", "CLAUDE.md"), "user", "claude");

  // Cursor rules directory (.cursor/rules/*.mdc, *.md)
  const rulesDir = resolve(join(cwd, ".cursor", "rules"));
  if (exists(rulesDir)) {
    try {
      for (const name of list(rulesDir).sort()) {
        if (!/\.(mdc|md)$/i.test(name)) continue;
        push(join(rulesDir, name), "project", "cursor-rule", "rule");
      }
    } catch { /* unreadable directory must not break doctor */ }
  }

  // Local skills (on-demand SKILL.md)
  for (const [scope, base] of [
    ["project", join(cwd, ".claude", "skills")],
    ["user", join(home, ".claude", "skills")],
  ]) {
    const absBase = resolve(base);
    if (!exists(absBase)) continue;
    try {
      for (const name of list(absBase).sort()) {
        if (String(name).startsWith(".")) continue;
        push(join(absBase, name, "SKILL.md"), scope, "skill", "on-demand");
      }
    } catch { /* ignore unreadable skill root */ }
  }

  return out;
}

/** Measure discovered files using a provided tokenizer function (or approximate fallback). */
export function analyzeContext(files, deps = {}) {
  const read = deps.read || readFileSync;
  const count = deps.countTokens || ((text) => Math.ceil(Buffer.byteLength(text, "utf8") / 4));
  const encoding = deps.encoding || (deps.countTokens ? "o200k_base" : "approx");

  const measured = [];
  const warnings = [];
  let startupTokens = 0;
  let startupLines = 0;
  let onDemandTokens = 0;

  for (const f of files) {
    let text;
    try { text = read(f.path, "utf8"); } catch { continue; }
    const bytes = Buffer.byteLength(text, "utf8");
    const lines = lineCount(text);
    const tokens = count(text);
    const load = f.load === "rule" ? cursorRuleLoad(text) : f.load;

    const notes = [];
    if (load === "startup") {
      startupTokens += tokens;
      startupLines += lines;
      if (lines > LINE_BUDGET) {
        notes.push(`>${LINE_BUDGET} lines; move enforceable rules to tests/lints`);
      }
      if (tokens > FILE_TOKEN_BUDGET) {
        notes.push(`>${FILE_TOKEN_BUDGET.toLocaleString("en-US")} startup tok`);
      }
    } else {
      onDemandTokens += tokens;
      if (f.kind === "skill" && lines > SKILL_LINE_BUDGET) {
        notes.push(`large SKILL.md (>${SKILL_LINE_BUDGET} lines)`);
      }
    }

    const row = { ...f, load, bytes, lines, tokens, notes };
    measured.push(row);
    for (const msg of notes) {
      warnings.push({ file: f.label, message: msg });
    }
  }

  if (startupTokens > TOTAL_TOKEN_BUDGET) {
    warnings.push({
      file: "startup-total",
      message: `${startupTokens.toLocaleString("en-US")} startup tokens loaded before turn 1 (>${TOTAL_TOKEN_BUDGET.toLocaleString("en-US")})`,
    });
  }

  const startupFiles = measured.filter((f) => f.load === "startup").sort((a, b) => b.tokens - a.tokens);
  const onDemandFiles = measured.filter((f) => f.load !== "startup").sort((a, b) => b.tokens - a.tokens);

  return {
    encoding,
    startup_tokens: startupTokens,
    startup_lines: startupLines,
    on_demand_tokens: onDemandTokens,
    files: measured,
    startup_files: startupFiles,
    on_demand_files: onDemandFiles,
    warnings,
  };
}

/** Discover and measure static agent context files using exact o200k_base when available. */
export async function measureContext(cwd = process.cwd(), home = homedir(), deps = {}) {
  const files = discoverContextFiles(cwd, home, deps);
  if (!files.length) return null;
  let countTokensFn = deps.countTokens;
  let encoding = deps.encoding;
  if (!countTokensFn) {
    try {
      const mod = await import("gpt-tokenizer/encoding/o200k_base");
      countTokensFn = (text) => mod.countTokens(text, PLAIN_TEXT);
      encoding = "o200k_base";
    } catch {
      encoding = "approx";
    }
  }
  return analyzeContext(files, { ...deps, countTokens: countTokensFn, encoding });
}

/** Compact terminal readout for `tashan doctor`. */
export function renderContextSummary(ctx, style = {}) {
  if (!ctx || !ctx.files.length) return "";
  const dim = style.dim || ((s) => s);
  const amber = style.amber || ((s) => s);
  const jade = style.jade || ((s) => s);

  const nStart = ctx.startup_files.length;
  const nDemand = ctx.on_demand_files.length;
  const tokLabel = `${ctx.startup_tokens.toLocaleString("en-US")} startup tok`;
  const headParts = [];
  if (nStart) headParts.push(`${tokLabel} across ${nStart} always-loaded file${nStart === 1 ? "" : "s"}`);
  if (nDemand) headParts.push(`${ctx.on_demand_tokens.toLocaleString("en-US")} tok in ${nDemand} on-demand rule/skill file${nDemand === 1 ? "" : "s"}`);

  let out = "  " + dim("context    ") + headParts.join(" · ") + dim(` (${ctx.encoding})`) + "\n";

  // Show top startup files (up to 4) with exact line + token count and any budget warning
  for (const f of ctx.startup_files.slice(0, 4)) {
    const flag = f.notes.length ? amber("!") : jade("·");
    const name = f.label.padEnd(28);
    const meta = `${String(f.tokens.toLocaleString("en-US")).padStart(6)} tok  ${String(f.lines).padStart(4)} lines`;
    out += `             ${flag} ${name} ${dim(meta)}` + (f.notes.length ? "  " + amber(f.notes[0]) : "") + "\n";
  }
  if (ctx.startup_files.length > 4) {
    out += "             " + dim(`+${ctx.startup_files.length - 4} more startup files`) + "\n";
  }

  // Surface oversized SKILL.md warnings
  for (const f of ctx.on_demand_files.filter((x) => x.notes.length).slice(0, 2)) {
    out += `             ${amber("!")} ${f.label.padEnd(28)} ${dim(`${f.tokens.toLocaleString("en-US")} tok`)}  ${amber(f.notes[0])}\n`;
  }

  if (ctx.startup_tokens > TOTAL_TOKEN_BUDGET) {
    out += "             " + amber(`↳ startup context exceeds ${TOTAL_TOKEN_BUDGET.toLocaleString("en-US")} tokens — move mechanically checkable rules into tests/lints`) + "\n";
  }
  return out + "\n";
}
