#!/usr/bin/env node
// Real Claude Code client acceptance test for `tashan policy export --target claude`.
//
// 1. Always runs end-to-end `cli/tashan.mjs policy export --target claude` on a fixture `.mcp.json`
//    and validates the output strictly against Claude Code's managed-mcp / claude-code-settings.json schema.
// 2. When a real `claude` CLI binary is present (CLAUDE_BIN env var or `claude` on PATH), executes
//    actual `claude mcp add` commands against the exported policy to prove Claude Code enforces:
//      - allowed stdio serverCommand   -> accepted (exit 0)
//      - allowed remote serverUrl      -> accepted (exit 0)
//      - denied stdio serverCommand    -> explicitly blocked by enterprise policy (exit != 0)
//      - unlisted stdio serverCommand  -> not allowed by enterprise policy (exit != 0)
//      - unlisted remote serverUrl     -> not allowed by enterprise policy (exit != 0)
//
// Run:
//   node tests/test_claude_policy_acceptance.mjs
//   CLAUDE_BIN=/path/to/claude REQUIRE_CLAUDE_BIN=1 node tests/test_claude_policy_acceptance.mjs

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateClaudeManagedPolicy } from "../cli/policy.mjs";

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const CLI = join(REPO, "cli", "tashan.mjs");

function findClaudeBin() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const which = spawnSync("which", ["claude"], { encoding: "utf8" });
  return which.status === 0 ? which.stdout.trim() : null;
}

const root = mkdtempSync(join(tmpdir(), "tashan-claude-accept-"));
const home = join(root, "home");
const repo = join(root, "repo");
mkdirSync(home, { recursive: true });
mkdirSync(join(repo, ".claude"), { recursive: true });

try {
  // Minimal deterministic local index fixture (no network needed)
  const indexPath = join(root, "index.json");
  writeFileSync(indexPath, JSON.stringify({
    capabilities: [
      {
        id: "pkg:@upstash/context7-mcp",
        name: "@upstash/context7-mcp",
        npm_pkg: "@upstash/context7-mcp",
        tashan_score: 98,
        vitality: "active",
        npm_latest_version: "1.0.21",
        sec_install_script: false,
        sec_advisory_count: 0,
      },
      {
        id: "remote:mcp.linear.app",
        name: "mcp.linear.app",
        kind: "remote",
        tashan_score: 88,
        vitality: "active",
        sec_advisory_count: 0,
      },
      {
        id: "pkg:@modelcontextprotocol/server-github",
        name: "@modelcontextprotocol/server-github",
        npm_pkg: "@modelcontextprotocol/server-github",
        tashan_score: null,
        npm_deprecated: true,
        vitality: "abandoned",
      },
    ],
  }), "utf8");

  // Project .mcp.json with 1 vetted stdio, 1 vetted remote, and 1 deprecated stdio server
  writeFileSync(join(repo, ".mcp.json"), JSON.stringify({
    mcpServers: {
      context7: { command: "npx", args: ["-y", "@upstash/context7-mcp"] },
      linear: { type: "http", url: "https://mcp.linear.app/sse" },
      github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
    },
  }, null, 2), "utf8");

  // 1. Export Claude managed-settings JSON end-to-end via tashan CLI
  const settingsPath = join(repo, ".claude", "settings.json");
  const exp = spawnSync(
    process.execPath,
    [CLI, "policy", "export", "--target", "claude", "--project-only", "--out", settingsPath],
    {
      cwd: repo,
      env: { ...process.env, HOME: home, TASHAN_DATA: indexPath, TASHAN_SITE: "http://127.0.0.1:1" },
      encoding: "utf8",
    }
  );
  assert.equal(exp.status, 0, `tashan policy export failed:\n${exp.stderr}`);
  assert.ok(exp.stderr.includes("denied github"), "stderr should explain why github was denied");

  const policy = JSON.parse(readFileSync(settingsPath, "utf8"));
  const schemaCheck = validateClaudeManagedPolicy(policy);
  assert.deepEqual(schemaCheck, { ok: true, errors: [] }, `schema errors: ${schemaCheck.errors.join("; ")}`);
  assert.equal(policy.allowManagedMcpServersOnly, true);
  assert.deepEqual(policy.allowedMcpServers, [
    { serverCommand: ["npx", "-y", "@upstash/context7-mcp"] },
    { serverUrl: "https://mcp.linear.app/sse" },
  ]);
  assert.deepEqual(policy.deniedMcpServers, [
    { serverCommand: ["npx", "-y", "@modelcontextprotocol/server-github"] },
  ]);
  console.log("  ok   exported Claude Code managed-settings JSON passes strict single-key schema");

  // 2. Real Claude Code client acceptance checks (when binary is installed)
  const claudeBin = findClaudeBin();
  if (!claudeBin) {
    if (process.env.REQUIRE_CLAUDE_BIN === "1") {
      throw new Error("REQUIRE_CLAUDE_BIN=1 set, but no `claude` binary found (set CLAUDE_BIN)");
    }
    console.log("  skip real Claude Code client checks (claude CLI not on PATH; set CLAUDE_BIN to run)");
    process.exit(0);
  }

  const runClaude = (args) => spawnSync(claudeBin, args, {
    cwd: repo,
    env: { ...process.env, HOME: home },
    encoding: "utf8",
  });

  const ver = runClaude(["--version"]);
  assert.equal(ver.status, 0, `claude --version failed: ${ver.stderr}`);

  // 2a. Allowed stdio serverCommand MUST succeed
  const okStdio = runClaude(["mcp", "add", "--scope", "local", "ok-ctx", "--", "npx", "-y", "@upstash/context7-mcp"]);
  assert.equal(okStdio.status, 0, `expected allowed stdio server to pass, got:\n${okStdio.stdout}\n${okStdio.stderr}`);

  // 2b. Allowed remote serverUrl MUST succeed
  const okRemote = runClaude(["mcp", "add", "--scope", "local", "--transport", "http", "ok-lin", "https://mcp.linear.app/sse"]);
  assert.equal(okRemote.status, 0, `expected allowed remote server to pass, got:\n${okRemote.stdout}\n${okRemote.stderr}`);

  // 2c. Denied deprecated stdio serverCommand MUST be explicitly blocked
  const badDenied = runClaude(["mcp", "add", "--scope", "local", "bad-gh", "--", "npx", "-y", "@modelcontextprotocol/server-github"]);
  assert.notEqual(badDenied.status, 0, "expected denied stdio server to be blocked");
  assert.match(badDenied.stdout + badDenied.stderr, /explicitly blocked by enterprise policy/i);

  // 2d. Unlisted stdio serverCommand MUST be blocked by allowlist
  const badUnlistedStdio = runClaude(["mcp", "add", "--scope", "local", "bad-unlisted", "--", "npx", "-y", "evil-unlisted-mcp"]);
  assert.notEqual(badUnlistedStdio.status, 0, "expected unlisted stdio server to be blocked");
  assert.match(badUnlistedStdio.stdout + badUnlistedStdio.stderr, /not allowed by enterprise policy/i);

  // 2e. Unlisted remote serverUrl MUST be blocked by allowlist
  const badUnlistedRemote = runClaude(["mcp", "add", "--scope", "local", "--transport", "http", "bad-remote", "https://evil.example.com/mcp"]);
  assert.notEqual(badUnlistedRemote.status, 0, "expected unlisted remote server to be blocked");
  assert.match(badUnlistedRemote.stdout + badUnlistedRemote.stderr, /not allowed by enterprise policy/i);

  console.log(`  ok   real Claude Code (${ver.stdout.trim()}) enforced allowlist + denylist across all 5 cases`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
