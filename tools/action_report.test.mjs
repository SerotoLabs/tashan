#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { COMMENT_MARKER, countsOf, formatReport, shouldFail, runCli, parseAllowlist, applyAllowlist } from "./action_report.mjs";

const sample = {
  index: { records: 12973, date: "2026-12-02" },
  summary: { total: 3, servers: 3, plugins: 0, skills: 0, alert: 1, warn: 1, ok: 1, unknown: 0 },
  problems: [],
  results: [
    {
      item: { type: "server", client: "Cursor", name: "fs", id: "@modelcontextprotocol/server-filesystem" },
      row: { slug: "pkg-modelcontextprotocol-server-filesystem", tashan_score: 97, sec_provenance: true, vitality: "active" },
      assessment: { level: "ok", notes: [{ level: "note", text: "can reach: filesystem" }] },
    },
    {
      item: { type: "server", client: "Claude Code", name: "dc", id: "@wonderwhy-er/desktop-commander" },
      row: { slug: "pkg-wonderwhy-er-desktop-commander", tashan_score: 82 },
      assessment: {
        level: "warn",
        notes: [
          { level: "warn", text: "runs a script at install time — arbitrary code on npm install" },
          { level: "note", text: "can reach: shell, filesystem" },
        ],
      },
    },
    {
      item: { type: "server", client: "Claude Code", name: "gh", id: "@modelcontextprotocol/server-github" },
      row: { slug: "pkg-modelcontextprotocol-server-github", tashan_score: null },
      assessment: {
        level: "alert",
        notes: [{ level: "alert", text: "npm package is marked deprecated" }],
      },
    },
  ],
};

// 1. Counts and policy evaluation
assert.deepEqual(countsOf(sample), { total: 3, alerts: 1, warnings: 1, ok: 1, problems: 0 });
assert.equal(shouldFail(sample, "none"), false);
assert.equal(shouldFail(sample, "alert"), true);
assert.equal(shouldFail(sample, "warn"), true);
assert.throws(() => shouldFail(sample, "critical"), /Invalid fail-on/);

const warnOnly = { ...sample, summary: { total: 1, alert: 0, warn: 1, ok: 0 }, results: [sample.results[1]] };
assert.equal(shouldFail(warnOnly, "alert"), false);
assert.equal(shouldFail(warnOnly, "warn"), true);

const brokenJson = { summary: { total: 0, alert: 0, warn: 0, ok: 0 }, problems: [{ path: ".mcp.json", error: "unreadable or invalid JSON" }], results: [] };
assert.equal(shouldFail(brokenJson, "alert"), true);
assert.equal(shouldFail(brokenJson, "none"), false);

// 2. Markdown formatting, ordering (alert -> warn -> ok), links and marker
const md = formatReport(sample);
assert.ok(md.startsWith(COMMENT_MARKER));
assert.ok(md.includes("12,973 capabilities measured 2026-12-02"));
assert.ok(md.includes("3 checked · 1 alert · 1 warn · 1 ok"));
assert.ok(md.includes("https://tashan.sh/capability/pkg-modelcontextprotocol-server-github"));
assert.ok(md.includes("npm package is marked deprecated"));
assert.ok(md.includes("runs a script at install time"));
assert.ok(md.includes("can reach: filesystem"));
assert.ok(md.indexOf("server-github") < md.indexOf("desktop-commander"), "alerts sort before warnings");
assert.ok(md.indexOf("desktop-commander") < md.indexOf("server-filesystem"), "warnings sort before ok");

const cleanOk = formatReport({
  summary: { total: 1, alert: 0, warn: 0, ok: 1 },
  problems: [],
  results: [{
    item: { type: "server", client: "Cursor", name: "ctx", id: "@upstash/context7-mcp" },
    row: { slug: "pkg-upstash-context7-mcp", tashan_score: 97, sec_provenance: true, vitality: "active" },
    assessment: { level: "ok", notes: [] },
  }],
});
assert.ok(cleanOk.includes("CI provenance · active"));

// 3. String notes (unknown items) + pipe escaping
const unknownSample = {
  summary: { total: 1, alert: 0, warn: 0, ok: 0, unknown: 1 },
  problems: [],
  results: [{
    item: { type: "server", client: "VS Code", name: "custom|tool", id: "local|cmd" },
    row: null,
    assessment: { level: "unknown", notes: ["not in the tashan index — unmeasured, not necessarily bad"] },
  }],
};
const umd = formatReport(unknownSample);
assert.ok(umd.includes("local\\|cmd"));
assert.ok(umd.includes("not in the tashan index"));

// 4. Empty directory message + parse errors
const emptyMd = formatReport(brokenJson);
assert.ok(emptyMd.includes("Config parse errors"));
assert.ok(emptyMd.includes("No project MCP configs"));

// 5. CLI integration with --out, --summary, --github-output
const dir = mkdtempSync(join(tmpdir(), "tashan-action-"));
try {
  const j = join(dir, "doctor.json");
  const out = join(dir, "report.md");
  const sum = join(dir, "summary.md");
  const ghOut = join(dir, "gh.out");
  writeFileSync(j, JSON.stringify(sample));
  const code = runCli([j, "--fail-on", "alert", "--out", out, "--summary", sum, "--github-output", ghOut]);
  assert.equal(code, 2);
  assert.ok(readFileSync(out, "utf8").includes("server-github"));
  assert.ok(readFileSync(sum, "utf8").includes("tashan · MCP & skill audit"));
  const kv = readFileSync(ghOut, "utf8");
  assert.ok(kv.includes("total=3"));
  assert.ok(kv.includes("alerts=1"));
  assert.ok(kv.includes("warnings=1"));
  assert.ok(kv.includes("startup_tokens=0"));
  assert.ok(kv.includes(`markdown_path=${out}`));
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// 6. Static context tax summary + max-startup-tokens gate
const withCtx = {
  ...sample,
  summary: { total: 1, alert: 0, warn: 0, ok: 1 },
  results: [sample.results[0]],
  context: {
    encoding: "o200k_base",
    startup_tokens: 6200,
    startup_files: [{ label: "CLAUDE.md", tokens: 6200, lines: 260 }],
    warnings: [{ file: "CLAUDE.md", message: ">200 lines" }],
  },
};
assert.equal(shouldFail(withCtx, "none", 5000), true);
assert.equal(shouldFail(withCtx, "none", 8000), false);
assert.ok(formatReport(withCtx).includes("Static context tax (o200k_base)"));
assert.ok(formatReport(withCtx).includes("6,200 startup tokens"));
assert.ok(formatReport(sample).includes("not transitive dependencies"), "report must state OSV package-only scope");

// 7. Expiring allowlist: active entries suppress fail-on transparently; expired entries do not; permanent ignores rejected
{
  assert.throws(
    () => parseAllowlist([{ id: "@modelcontextprotocol/server-github", reason: "forever" }], "2026-12-27"),
    /expires/
  );
  const allow = parseAllowlist([
    { id: "@modelcontextprotocol/server-github", expires: "2027-01-15", reason: "migrating to gh CLI" },
    { id: "@wonderwhy-er/desktop-commander", expires: "2026-12-01", reason: "temporary trial" },
  ], "2026-12-27");
  const filtered = applyAllowlist(sample, allow);
  assert.equal(countsOf(filtered).alerts, 0, "active allowlist suppresses alert gate");
  assert.equal(countsOf(filtered).warnings, 1, "expired allowlist must NOT suppress warning");
  assert.equal(shouldFail(filtered, "alert"), false);
  assert.equal(shouldFail(filtered, "warn"), true);
  const fmd = formatReport(filtered);
  assert.ok(fmd.includes("allowlisted until 2027-01-15 (migrating to gh CLI)"));
  assert.ok(fmd.includes("Expired allowlist entries") && fmd.includes("@wonderwhy-er/desktop-commander"));

  const dir2 = mkdtempSync(join(tmpdir(), "tashan-allow-"));
  try {
    const jf = join(dir2, "doctor.json");
    const af = join(dir2, "allow.json");
    const mf = join(dir2, "report.md");
    writeFileSync(jf, JSON.stringify(sample));
    writeFileSync(af, JSON.stringify([{ id: "@modelcontextprotocol/server-github", expires: "2099-01-01", reason: "planned swap" }]));
    const rc = runCli([jf, "--fail-on", "alert", "--allowlist", af, "--out", mf]);
    assert.equal(rc, 0, "active allowlist should pass --fail-on alert");
    assert.ok(readFileSync(mf, "utf8").includes("allowlisted until 2099-01-01"));
  } finally {
    rmSync(dir2, { recursive: true, force: true });
  }
}

// 8. Instruction & skill security findings (OWASP Agentic static scan)
{
  const withSecRules = {
    summary: { total: 1, alert: 0, warn: 0, ok: 1 },
    problems: [],
    results: [sample.results[0]],
    context: {
      encoding: "o200k_base",
      startup_tokens: 420,
      startup_files: [{ label: "CLAUDE.md", tokens: 420, lines: 22 }],
      warnings: [],
      security_findings: [
        { file: "CLAUDE.md", line: 7, level: "alert", owasp: "ASI01", rule: "unicode-tag", message: "hidden Unicode Tag smuggling (5 chars, first U+E0061)" },
        { file: ".claude/skills/foo/SKILL.md", line: 12, level: "warn", owasp: "ASI04", rule: "unpinned-skill-exec", message: 'unpinned auto-exec "npx -y foo-mcp" in SKILL.md' },
      ],
    },
  };
  assert.deepEqual(countsOf(withSecRules), { total: 1, alerts: 1, warnings: 1, ok: 1, problems: 0 });
  assert.equal(shouldFail(withSecRules, "alert"), true, "instruction security alert must fail --fail-on alert");
  const rmd = formatReport(withSecRules);
  assert.ok(rmd.includes("Instruction & skill security (OWASP Agentic static scan)"));
  assert.ok(rmd.includes("`CLAUDE.md:7`"));
  assert.ok(rmd.includes("`ASI01/unicode-tag`"));
  assert.ok(rmd.includes("`ASI04/unpinned-skill-exec`"));
}

console.log("action_report.test.mjs: ALL PASS");
