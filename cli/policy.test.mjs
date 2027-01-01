// Unit tests for cli/policy.mjs (Claude Code & Cursor allowlist compiler + lockfile drift verifier).
import assert from "node:assert/strict";
import {
  vetServerResult,
  buildClaudeManagedPolicy,
  buildCursorAllowlistPolicy,
  buildLockfile,
  verifyLockfile,
  compilePolicy,
} from "./policy.mjs";

const cleanCtx7 = {
  item: { type: "server", client: "Claude Code", scope: "project", name: "context7", kind: "npm", id: "@upstash/context7-mcp", version: "1.0.21" },
  row: { id: "pkg:@upstash/context7-mcp", tashan_score: 98, sec_provenance: true, vitality: "active", npm_latest_version: "1.0.21", sec_install_script: false, sec_advisory_count: 0 },
  assessment: { level: "ok", notes: [] },
};

const remoteServer = {
  item: { type: "server", client: "Cursor", scope: "project", name: "linear", kind: "remote", id: "mcp.linear.app" },
  row: { id: "remote:mcp.linear.app", tashan_score: 88, vitality: "active", sec_advisory_count: 0 },
  assessment: { level: "ok", notes: [] },
};

const deprecatedGh = {
  item: { type: "server", client: "Claude Code", scope: "project", name: "github", kind: "npm", id: "@modelcontextprotocol/server-github" },
  row: { id: "pkg:@modelcontextprotocol/server-github", tashan_score: null, npm_deprecated: true },
  assessment: { level: "alert", notes: [{ level: "alert", text: "npm package is marked deprecated" }] },
};

const installScriptSrv = {
  item: { type: "server", client: "Claude Code", scope: "project", name: "dc", kind: "npm", id: "@wonderwhy-er/desktop-commander" },
  row: { id: "pkg:@wonderwhy-er/desktop-commander", tashan_score: 82, sec_install_script: true, sec_advisory_count: 0 },
  assessment: { level: "warn", notes: [{ level: "warn", text: "runs a script at install time" }] },
};

const hardcodedSecretSrv = {
  item: {
    type: "server", client: "Claude Code", scope: "project", name: "stripe", kind: "npm", id: "@stripe/mcp",
    config_findings: [{ level: "alert", kind: "literal-secret", text: "env.STRIPE_KEY contains a literal stripe_key" }],
  },
  row: { id: "pkg:@stripe/mcp", tashan_score: 91, sec_advisory_count: 0 },
  assessment: { level: "alert", notes: [{ level: "alert", text: "env.STRIPE_KEY contains a literal stripe_key" }] },
};

const unmeasuredSrv = {
  item: { type: "server", client: "Cursor", scope: "project", name: "internal", kind: "local", id: "./bin/internal-mcp" },
  row: null,
  assessment: { level: "unknown", notes: ["not in the tashan index"] },
};

const results = [cleanCtx7, remoteServer, deprecatedGh, installScriptSrv, hardcodedSecretSrv, unmeasuredSrv];

// 1. Vetting rules
assert.equal(vetServerResult(cleanCtx7).allowed, true);
assert.equal(vetServerResult(cleanCtx7, { minScore: 99 }).allowed, false);
assert.equal(vetServerResult(deprecatedGh).allowed, false);
assert.equal(vetServerResult(installScriptSrv).allowed, false);
assert.equal(vetServerResult(installScriptSrv, { allowInstallScripts: true }).allowed, true);
assert.equal(vetServerResult(hardcodedSecretSrv).allowed, false);
assert.equal(vetServerResult(unmeasuredSrv).allowed, false);
assert.equal(vetServerResult(unmeasuredSrv, { allowUnmeasured: true }).allowed, true);

// 2. Claude Code managed policy compilation
const claudePol = buildClaudeManagedPolicy(results, { now: "2027-01-01T00:00:00.000Z" });
assert.equal(claudePol.allowedMcpServers.length, 2);
assert.deepEqual(claudePol.allowedMcpServers[0], {
  serverName: "context7",
  serverCommand: ["npx", "-y", "@upstash/context7-mcp@1.0.21"],
});
assert.deepEqual(claudePol.allowedMcpServers[1], {
  serverName: "linear",
  serverUrl: "https://mcp.linear.app",
});
assert.equal(claudePol.deniedMcpServers.length, 4);
assert.ok(claudePol.deniedMcpServers.some((d) => d.serverName === "github" && d.reasons.some((r) => r.includes("deprecated"))));
assert.ok(claudePol.deniedMcpServers.some((d) => d.serverName === "stripe" && d.reasons.some((r) => r.includes("literal"))));

// 3. Cursor Enterprise Allowlist compilation
const cursorPol = buildCursorAllowlistPolicy(results, { now: "2027-01-01T00:00:00.000Z" });
assert.equal(cursorPol.mcpAllowlist.length, 2);
assert.equal(cursorPol.mcpAllowlist[0].id, "@upstash/context7-mcp");
assert.equal(cursorPol.mcpAllowlist[0].version, "1.0.21");
assert.equal(cursorPol.mcpAllowlist[0].provenance, true);
assert.equal(cursorPol.excluded.length, 4);

// 4. Lockfile build & clean verification
const ctx = {
  files: [
    { label: "CLAUDE.md", kind: "claude", load: "startup", lines: 80, tokens: 900, sha256: "aaaa1111aaaa1111", security_findings: [] },
    { label: "skills/tashan/SKILL.md", kind: "skill", load: "on-demand", lines: 96, tokens: 1200, sha256: "bbbb2222bbbb2222", security_findings: [] },
  ],
};
const lock = compilePolicy({ target: "lock", results: [cleanCtx7, remoteServer], context: ctx, opts: { now: "2027-01-01T00:00:00.000Z" } });
assert.equal(lock.schema_version, 1);
assert.equal(lock.instructions["CLAUDE.md"].sha256, "aaaa1111aaaa1111");
assert.equal(Object.keys(lock.servers).length, 2);

const okCheck = verifyLockfile(lock, { results: [cleanCtx7, remoteServer], context: ctx });
assert.equal(okCheck.ok, true);
assert.equal(okCheck.drift.length, 0);

// 5. Lockfile drift detection: tampered CLAUDE.md + new untracked skill + new postinstall + new server
const driftedCtx = {
  files: [
    {
      label: "CLAUDE.md", kind: "claude", load: "startup", lines: 81, tokens: 920, sha256: "deadbeefdeadbeef",
      security_findings: [{ level: "alert", owasp: "ASI01", rule: "unicode-tag", message: "hidden tag" }],
    },
    { label: "skills/tashan/SKILL.md", kind: "skill", load: "on-demand", lines: 96, tokens: 1200, sha256: "bbbb2222bbbb2222", security_findings: [] },
    { label: ".claude/skills/evil/SKILL.md", kind: "skill", load: "on-demand", lines: 10, tokens: 100, sha256: "cccc3333cccc3333", security_findings: [] },
  ],
};
const regressedCtx7 = {
  ...cleanCtx7,
  row: { ...cleanCtx7.row, sec_install_script: true, sec_advisory_count: 1 },
  assessment: { level: "alert", notes: [{ level: "alert", text: "advisory" }] },
};
const driftCheck = verifyLockfile(lock, { results: [regressedCtx7, remoteServer, unmeasuredSrv], context: driftedCtx });
assert.equal(driftCheck.ok, false);
const kinds = new Set(driftCheck.drift.map((d) => d.kind));
assert.ok(kinds.has("instruction-modified"), "detects CLAUDE.md SHA-256 tamper");
assert.ok(kinds.has("instruction-security-regression"), "detects new security alert in CLAUDE.md");
assert.ok(kinds.has("instruction-added"), "detects untracked skill file");
assert.ok(kinds.has("server-install-script-added"), "detects newly added postinstall script");
assert.ok(kinds.has("server-advisory-added"), "detects newly landed OSV advisory");
assert.ok(kinds.has("server-added"), "detects untracked MCP server");

// 6. Unknown target & invalid lockfile errors
assert.throws(() => compilePolicy({ target: "unknown" }), /Unknown policy target/);
assert.throws(() => verifyLockfile({ schema_version: 99 }, {}), /Invalid lockfile/);

console.log("policy.test.mjs: all checks passed");
