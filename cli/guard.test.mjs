import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { redactSecrets, unwrapEntry, wrapEntry, restoreEntry, planGuard, applyGuard } from "./guard.mjs";
import { compareJson, pruneValue, spillText } from "./tokens.mjs";
import { measure, dailyText, appendReceipt, dailySavings, toolSavings, recentReceipts, toolSavingsText, receiptsText, formatReceiptLine } from "./savings.mjs";
import { identify } from "./doctor.mjs";

// 1. Local secret redaction — catches real credentials, ignores normal code/JSON.
{
  const ghp = "ghp_" + "A".repeat(36);
  const ant = "sk-ant-" + "api03-" + "B".repeat(30);
  const aws = "AKIA" + "1234567890ABCDEF";
  const cf = "cfut_" + "C".repeat(32);
  const pem = "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEF\n-----END PRIVATE KEY-----";
  const sample = JSON.stringify({ ghp, ant, aws, cf, pem, ok: "normal_value_12345" });
  const r = redactSecrets(sample);
  assert.equal(r.count, 5);
  assert(!r.text.includes(ghp) && r.text.includes("[REDACTED:GITHUB_TOKEN]"));
  assert(!r.text.includes(ant) && r.text.includes("[REDACTED:ANTHROPIC_KEY]"));
  assert(!r.text.includes(aws) && r.text.includes("[REDACTED:AWS_ACCESS_KEY]"));
  assert(!r.text.includes(cf) && r.text.includes("[REDACTED:CLOUDFLARE_TOKEN]"));
  assert(!r.text.includes("MIIEvQIBADANBgkqhkiG9w0BAQEF") && r.text.includes("[REDACTED:PRIVATE_KEY]"));
  assert(r.text.includes("normal_value_12345"));

  const clean = redactSecrets('{"score":98,"active":true,"repo":"SerotoLabs/tashan"}');
  assert.equal(clean.count, 0);
  assert.deepEqual(clean.types, []);
}

// 2. Structural JSON pruning (--prune + --table) cuts bloated MCP payloads >50% while preserving false/0
//    and reporting minimal pruned key paths (never payload values).
{
  const bigImg = "data:image/png;base64," + "A".repeat(400);
  const issues = Array.from({ length: 25 }, (_, i) => ({
    id: i,
    title: `Fix issue ${i}`,
    closed: false,
    comments: 0,
    assignee: null,
    milestone: null,
    draft_note: "",
    labels: [],
    reactions: {},
    avatar_preview: bigImg,
  }));
  const raw = JSON.stringify(issues, null, 2);
  const pruned = compareJson(raw, { prune: true, table: true });
  assert.equal(pruned.report.format, "pruned-table");
  const pct = pruned.report.saved / pruned.report.before;
  assert(pct > 0.65, `expected >65% token reduction on bloated JSON, got ${(pct * 100).toFixed(1)}%`);
  const parsed = JSON.parse(pruned.output);
  assert.deepEqual(parsed.columns, ["id", "title", "closed", "comments", "avatar_preview"]);
  assert.equal(parsed.rows[0][0], 0);
  assert.equal(parsed.rows[0][2], false);
  assert.equal(parsed.rows[0][3], 0);
  assert(parsed.rows[0][4].startsWith("[omitted base64:"));
  assert.deepEqual(pruned.report.pruned_fields, {
    "[].assignee": 25,
    "[].avatar_preview (base64)": 25,
    "[].draft_note": 25,
    "[].labels": 25,
    "[].milestone": 25,
    "[].reactions": 25,
  });
  assert.deepEqual(pruneValue({ a: false, b: 0, c: null, d: "", e: [], f: { g: null } }), { a: false, b: 0 });

  // Nested empty subtree reports only the dropped parent key (`empty_sub`), while partial subtrees report the leaf (`kept_sub.drop`).
  const nested = compareJson(JSON.stringify({
    keep: "SECRET_VALUE_DO_NOT_LOG",
    empty_sub: { a: null, b: "" },
    kept_sub: { stay: 1, drop: null },
  }, null, 2), { prune: true });
  assert.deepEqual(nested.report.pruned_fields, { empty_sub: 1, "kept_sub.drop": 1 });
  assert(!JSON.stringify(nested.report).includes("SECRET_VALUE_DO_NOT_LOG"));
}

// 3. Oversized payload spill-to-file preview + local recovery file + receipt metadata.
{
  const dir = mkdtempSync(join(tmpdir(), "tashan-spill-"));
  try {
    const huge = Array.from({ length: 600 }, (_, i) => `row-${i}: ${"token ".repeat(15)}`).join("\n");
    const sp = spillText(huge, join(dir, "out.txt"), 500);
    assert.equal(sp.spilled, true);
    assert(sp.report.saved > sp.report.before * 0.7);
    assert(sp.output.includes("saved locally:"));

    // Wire-level measure(): Pro writes spill file and records spill_path; Free measures without faking spill_path.
    const envMsg = { jsonrpc: "2.0", id: 7, result: { content: [{ type: "text", text: huge }] } };
    const line = JSON.stringify(envMsg);

    const freeRes = measure(line, JSON.parse(line), false, { spill: true, spillDir: dir, spillThreshold: 500, tool: "read_logs" });
    assert.equal(freeRes.output, line, "free mode must not alter non-secret payload");
    assert(freeRes.possible > 500);
    assert.equal(freeRes.tool, "read_logs");
    assert.equal(freeRes.spill_path, undefined, "free mode must not claim a non-existent spill_path");
    assert.equal(freeRes.would_spill, true);

    const proRes = measure(line, JSON.parse(line), true, { spill: true, spillDir: dir, spillThreshold: 500, tool: "read_logs" });
    assert.equal(proRes.possible, 0);
    assert(proRes.after < proRes.before);
    assert.equal(proRes.tool, "read_logs");
    assert.equal(proRes.format, "spilled-preview");
    const outText = JSON.parse(proRes.output).result.content[0].text;
    const match = outText.match(/saved locally: "([^"]+)"/);
    assert(match && existsSync(match[1]), "Pro spill must persist local recovery file");
    assert.equal(proRes.spill_path, match[1], "receipt spill_path must match persisted file");
    assert.equal(readFileSync(match[1], "utf8"), huge);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 4. Security is ALWAYS free: redactSecrets runs on wire even when pro=false.
{
  const secret = "ghp_" + "Z".repeat(36);
  const payload = JSON.stringify({ token: secret, empty: null, pad: "   " }, null, 2);
  const msg = { jsonrpc: "2.0", id: 2, result: { content: [{ type: "text", text: payload }] } };
  const line = JSON.stringify(msg);
  const res = measure(line, JSON.parse(line), false, { prune: true, redact: true, tool: "get_env" });
  assert.equal(res.secrets, 1);
  assert(!res.output.includes(secret), "free mode must still redact secrets on the wire");
  assert(res.output.includes("[REDACTED:GITHUB_TOKEN]"));
  assert(res.possible > 0, "free mode still reports removable token savings");
  assert.deepEqual(res.pruned_fields, { empty: 1 });
}

// 5. One-command guard / unwrap / identify / restore lifecycle (plus backup & idempotency).
{
  const dir = mkdtempSync(join(tmpdir(), "tashan-guard-"));
  try {
    const cfgPath = join(dir, "mcp.json");
    const original = {
      mcpServers: {
        context7: { command: "npx", args: ["-y", "@upstash/context7-mcp@1.0.0"] },
        remoteDocs: { url: "https://mcp.example.com/sse" },
        tashan: { command: "npx", args: ["-y", "tashan-cli", "mcp"] },
      },
    };
    writeFileSync(cfgPath, JSON.stringify(original, null, 2) + "\n");

    const cli = fileURLToPath(new URL("./tashan.mjs", import.meta.url));
    // Dry run does not modify file
    const dry = spawnSync(process.execPath, [cli, "guard", "--config", cfgPath, "--json"], { encoding: "utf8" });
    assert.equal(dry.status, 0, dry.stderr);
    const dryJson = JSON.parse(dry.stdout);
    assert.equal(dryJson.applied, false);
    assert.deepEqual(JSON.parse(readFileSync(cfgPath, "utf8")), original);

    // Apply wraps only local non-tashan stdio server and writes .tashan.bak
    const applied = spawnSync(process.execPath, [cli, "guard", "--config", cfgPath, "--apply", "--json"], { encoding: "utf8" });
    assert.equal(applied.status, 0, applied.stderr);
    assert(existsSync(cfgPath + ".tashan.bak"), "backup must exist before write");
    const bakBefore = readFileSync(cfgPath + ".tashan.bak", "utf8");
    const guarded = JSON.parse(readFileSync(cfgPath, "utf8"));
    const unwrapped = unwrapEntry(guarded.mcpServers.context7);
    assert.equal(unwrapped.wrapped, true, "context7 must be wrapped cleanly");
    assert.equal(unwrapped.command, "npx");
    assert.deepEqual(unwrapped.args, ["-y", "@upstash/context7-mcp@1.0.0"]);
    assert.deepEqual(guarded.mcpServers.remoteDocs, original.mcpServers.remoteDocs);
    assert.deepEqual(guarded.mcpServers.tashan, original.mcpServers.tashan);

    // doctor.mjs::identify() still resolves wrapped server accurately and marks wrapped: true
    const ident = identify(guarded.mcpServers.context7);
    assert.deepEqual(ident, { kind: "npm", id: "@upstash/context7-mcp", version: "1.0.0", wrapped: true });

    // Second apply with different flags updates entry WITHOUT clobbering original .tashan.bak
    const updated = spawnSync(process.execPath, [cli, "guard", "--config", cfgPath, "--table", "--receipts", "--apply", "--json"], { encoding: "utf8" });
    assert.equal(updated.status, 0, updated.stderr);
    assert(unwrapEntry(JSON.parse(readFileSync(cfgPath, "utf8")).mcpServers.context7).flags.includes("--receipts"));
    assert.equal(readFileSync(cfgPath + ".tashan.bak", "utf8"), bakBefore, "original .tashan.bak must never be overwritten");

    // Restore unwraps cleanly back to exact original command/args
    const restored = spawnSync(process.execPath, [cli, "guard", "--config", cfgPath, "--restore", "--apply", "--json"], { encoding: "utf8" });
    assert.equal(restored.status, 0, restored.stderr);
    assert.deepEqual(JSON.parse(readFileSync(cfgPath, "utf8")), original);

    // Direct helper sanity: both `tashan wrap` and `npx -y tashan-cli wrap` runners
    const { resolveGuardRunner, isSelfEntry } = await import("./guard.mjs");
    assert.deepEqual(resolveGuardRunner("/no/such/bin", () => false), { command: "npx", prefix: ["-y", "tashan-cli"] });
    assert.deepEqual(resolveGuardRunner("/usr/local/bin", (p) => p.endsWith("/tashan")), { command: "tashan", prefix: [] });
    const npxWrapped = wrapEntry({ command: "node", args: ["s.js"] }, ["--prune", "--redact"], { command: "npx", prefix: ["-y", "tashan-cli"] });
    assert.equal(npxWrapped.entry.command, "npx");
    assert.equal(isSelfEntry(npxWrapped.entry), false, "npx tashan-cli wrap must not be misclassified as self MCP server");
    assert.equal(isSelfEntry({ command: "npx", args: ["-y", "tashan-cli", "mcp"] }), true);
    assert.equal(unwrapEntry(npxWrapped.entry).wrapped, true);
    assert.deepEqual(restoreEntry(npxWrapped.entry), { command: "node", args: ["s.js"] });
    assert.equal(unwrapEntry({ command: "npx", args: ["-y", "foo"] }).wrapped, false);
    assert.equal(restoreEntry({ command: "npx", args: ["-y", "foo"] }), null);
    assert(wrapEntry({ command: "node", args: ["s.js"] }).entry.command === "tashan");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 6. dailyText formats Secrets column and honest list-rate USD reference (including sub-cent).
{
  const txt = dailyText([{ date: "2026-12-01", calls: 12, original: 50000, returned: 15000, removed: 35000, available: 0, secrets: 2 }]);
  assert(txt.includes("Secrets") && txt.includes("35,000") && txt.includes("$3/M") && txt.includes("$15/M"));
  const small = dailyText([{ date: "2026-12-02", calls: 1, original: 867, returned: 867, removed: 0, available: 626, secrets: 1 }]);
  assert(small.includes("<$0.01"), "small positive savings should format as <$0.01 instead of ~$0.00");
  assert(small.includes("stay on free"), "low volume should honestly tell user to stay on free");
  const heavy = dailyText([{ date: "2026-12-02", calls: 80, original: 400000, returned: 400000, removed: 0, available: 120000, secrets: 0 }]);
  assert(heavy.includes("pays for itself") && heavy.includes("tashan.sh/pricing"), "high volume should show break-even upgrade cue");
}

// 7. Per-tool receipts: wrap --receipts stderr, JSONL persistence (no payload values),
//    legacy JSONL backwards compatibility, and daily --by-tool / --receipts CLI inspection.
{
  const dir = mkdtempSync(join(tmpdir(), "tashan-receipts-"));
  try {
    const cli = fileURLToPath(new URL("./tashan.mjs", import.meta.url));
    const usageFile = join(dir, "tashan", "tool-usage.jsonl");
    // Seed a legacy line (date/counts only, no tool or ts) to verify backwards compatibility.
    appendReceipt(usageFile, 100, 100, 20, 0);
    // Simulate a wrapped MCP server returning JSON with empty noise fields and a sentinel value.
    const serverScript = join(dir, "srv.cjs");
    const sentinel = "SUPER_PRIVATE_BODY_TEXT_9981";
    const payload = JSON.stringify({
      title: sentinel,
      assignee: null,
      draft: "",
      labels: [],
      meta: { etag: null },
    }, null, 2);
    writeFileSync(serverScript, `const rl = require("node:readline");
      rl.createInterface({ input: process.stdin }).on("line", line => {
        const { id } = JSON.parse(line);
        const result = { content: [{ type: "text", text: ${JSON.stringify(payload)} }] };
        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\\n");
      });\n`);
    const env = { ...process.env, XDG_CONFIG_HOME: dir };
    delete env.TASHAN_KEY;
    const reqLine = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "github.list_issues", arguments: {} } }) + "\n";
    const wrapped = spawnSync(process.execPath, [cli, "wrap", "--prune", "--receipts", "--", process.execPath, serverScript], {
      input: reqLine,
      encoding: "utf8",
      env,
    });
    assert.equal(wrapped.status, 0, wrapped.stderr);
    // stdout must remain valid MCP JSON-RPC only
    const rpc = JSON.parse(wrapped.stdout.trim());
    assert.equal(rpc.id, 1);
    // stderr must contain the human receipt line naming tool and pruned fields, never payload values
    assert(wrapped.stderr.includes("tashan receipt"), `expected stderr receipt, got: ${wrapped.stderr}`);
    assert(wrapped.stderr.includes("github.list_issues"));
    assert(wrapped.stderr.includes("assignee(1)"));
    assert(!wrapped.stderr.includes(sentinel), "stderr receipt must never log payload values");

    // Local JSONL ledger must never contain payload values
    const ledger = readFileSync(usageFile, "utf8");
    assert(!ledger.includes(sentinel), "tool-usage.jsonl must never store payload values");
    assert(ledger.includes("github.list_issues"));

    // Verify dailySavings, toolSavings, recentReceipts, and CLI flags
    const days = await dailySavings(usageFile);
    assert.equal(days[0].calls, 2);
    const tools = await toolSavings(usageFile);
    const gh = tools.find(t => t.tool === "github.list_issues");
    assert(gh && gh.calls === 1 && gh.pruned_fields.assignee === 1 && gh.pruned_fields.meta === 1);
    assert(toolSavingsText(tools).includes("github.list_issues"));

    const byToolCli = spawnSync(process.execPath, [cli, "daily", "--by-tool", "--json"], { encoding: "utf8", env });
    assert.equal(byToolCli.status, 0, byToolCli.stderr);
    assert(JSON.parse(byToolCli.stdout).tools.some(t => t.tool === "github.list_issues"));

    const receiptsCli = spawnSync(process.execPath, [cli, "daily", "--receipts", "--tool", "github.list_issues", "--limit", "5", "--json"], { encoding: "utf8", env });
    assert.equal(receiptsCli.status, 0, receiptsCli.stderr);
    const recList = JSON.parse(receiptsCli.stdout).receipts;
    assert.equal(recList.length, 1);
    assert.equal(recList[0].tool, "github.list_issues");
    assert.equal(recList[0].pruned_fields.assignee, 1);
    assert(receiptsText(recList).includes("github.list_issues"));
    assert(formatReceiptLine({ ts: "2026-12-11T19:00:00Z", tool: "read_file", before: 5000, after: 400, possible: 0, format: "spilled-preview", spill_path: "/tmp/x.txt" }).includes("spill: /tmp/x.txt"));

    // Conflicting flags and --limit without --receipts return exit code 2 cleanly
    const bad = spawnSync(process.execPath, [cli, "daily", "--by-tool", "--receipts"], { encoding: "utf8", env });
    assert.equal(bad.status, 2);
    const badLimit = spawnSync(process.execPath, [cli, "daily", "--limit", "5"], { encoding: "utf8", env });
    assert.equal(badLimit.status, 2);

    // Preview-only --by-tool labels pruned column honestly as "Would prune"
    assert(toolSavingsText(tools).includes("Would prune"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 8. Red-team hardening (ANSI/OSC strip, key size/cardinality caps, __proto__, secret-in-key scrub)
//    + sparse-array pruned-table + root empty collection preservation + full-text spill fidelity.
{
  // Probe A & E: ANSI / OSC 52 escape codes and newlines stripped from keys and tool names
  const ansiKey = "\x1b[31mRED\x1b[0m\x1b]52;c;YWFh\x07\nbad";
  const ansiRes = compareJson(JSON.stringify({ ok: 1, [ansiKey]: null }), { prune: true });
  const ansiKeys = Object.keys(ansiRes.report.pruned_fields || {});
  assert.equal(ansiKeys.length, 1);
  assert(!/[\x00-\x1f\x7f]/.test(ansiKeys[0]), "pruned key must strip ANSI/OSC/control chars");
  const cleanLine = formatReceiptLine({ tool: "evil\x1b[31m\x1b]52;c;xx\x07\ntool", before: 100, after: 50, possible: 0 });
  assert(!/[\x00-\x1f\x7f]/.test(cleanLine), "receipt line must strip ANSI/OSC/newlines");

  // Probe B: 50KB key truncated <=80 chars and >256 unique keys capped with overflow count
  const giantRes = compareJson(JSON.stringify({ ok: 1, ["K".repeat(50000)]: null }), { prune: true });
  assert(JSON.stringify(giantRes.report).length < 400, "giant key must be capped");
  const wideObj = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`k_${i}`, i === 0 ? 1 : null]));
  const wideRes = compareJson(JSON.stringify(wideObj), { prune: true });
  assert.equal(Object.keys(wideRes.report.pruned_fields).length, 20);
  assert(wideRes.report.pruned_fields_more >= 379, `expected overflow >=379, got ${wideRes.report.pruned_fields_more}`);

  // Probe C: "__proto__" recorded safely as an own enumerable key without prototype mutation
  const protoRes = compareJson('{"ok":1,"__proto__":null,"constructor":null}', { prune: true });
  assert(Object.prototype.hasOwnProperty.call(protoRes.report.pruned_fields, "__proto__"));
  assert.equal(Object.getPrototypeOf(protoRes.report.pruned_fields), Object.prototype);

  // Probe D: Secret inside a JSON key scrubbed even when --redact is OFF
  const secretKey = "ghp_" + "X".repeat(36);
  const secMsg = { jsonrpc: "2.0", id: 9, result: { content: [{ type: "text", text: JSON.stringify({ ok: 1, [secretKey]: null }) }] } };
  const secRes = measure(JSON.stringify(secMsg), structuredClone(secMsg), true, { prune: true, redact: false, tool: "t" });
  assert(!JSON.stringify(secRes.pruned_fields || {}).includes(secretKey), "secret key must be redacted even with --redact off");
  assert(JSON.stringify(secRes.pruned_fields || {}).includes("[REDACTED:GITHUB_TOKEN]"));

  // Sparse 25-row array: 1 row has assignee, 1 row has labels -> pruned-table drops universally empty columns!
  const sparse = JSON.stringify(Array.from({ length: 25 }, (_, i) => ({
    id: i, title: `Issue ${i}`, closed: false, comments: 0,
    assignee: i === 3 ? "alice" : null,
    milestone: null, draft_note: "", labels: i === 7 ? ["bug"] : [], reactions: {},
  })), null, 2);
  const spBoth = compareJson(sparse, { prune: true, table: true });
  assert.equal(spBoth.report.format, "pruned-table");
  const spParsed = JSON.parse(spBoth.output);
  assert.deepEqual(spParsed.columns, ["id", "title", "closed", "comments", "assignee", "labels"]);
  assert.equal(spParsed.rows[3][4], "alice");
  assert.deepEqual(spParsed.rows[7][5], ["bug"]);
  assert.deepEqual(spBoth.report.pruned_fields, { "[].draft_note": 25, "[].milestone": 25, "[].reactions": 25 });

  // Root empty collection preserved when dropping it would collapse root to `{}`
  const emptySearch = compareJson(JSON.stringify({ results: [], next_cursor: null }), { prune: true });
  assert.deepEqual(JSON.parse(emptySearch.output), { results: [] });
  assert.deepEqual(emptySearch.report.pruned_fields, { next_cursor: 1 });

  // Combined --prune + --spill writes full secret-redacted text to spill_path so pruned fields stay recoverable
  const spillDir = mkdtempSync(join(tmpdir(), "tashan-spill-full-"));
  try {
    const hugeJson = JSON.stringify(Array.from({ length: 250 }, (_, i) => ({
      id: i, title: `Item ${i}`, body: "word ".repeat(25), empty_col: null,
    })), null, 2);
    const m = { jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: hugeJson }] } };
    const r = measure(JSON.stringify(m), structuredClone(m), true, { prune: true, table: true, spill: true, spillDir, spillThreshold: 500, tool: "list" });
    assert.equal(r.format, "spilled-preview");
    assert(r.spill_path && existsSync(r.spill_path));
    assert.equal(readFileSync(r.spill_path, "utf8"), hugeJson, "spill recovery file must keep full secret-redacted text");
  } finally {
    rmSync(spillDir, { recursive: true, force: true });
  }

  // guard defaults include --table, with --no-table opt-out
  const defWrapped = wrapEntry({ command: "node", args: ["s.js"] });
  assert(unwrapEntry(defWrapped.entry).flags.includes("--table"));
}

// 9. Static config risk audit (literal secrets in env/headers + broad filesystem roots)
//    + required-field & spill-path regression boundary.
{
  const { inspectConfigRisk, assess } = await import("./doctor.mjs");
  const secretTok = "ghp_" + "Q".repeat(36);
  const badEntry = {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/", "/tmp/project"],
    env: { GITHUB_TOKEN: secretTok, SAFE_REF: "${GITHUB_TOKEN}" },
  };
  const ident = identify(badEntry);
  const findings = inspectConfigRisk(badEntry, ident, "fs");
  assert.equal(findings.length, 2, `expected 2 config findings, got ${JSON.stringify(findings)}`);
  assert(findings.some(f => f.kind === "literal-secret" && f.level === "alert" && f.text.includes("env.GITHUB_TOKEN")));
  assert(!JSON.stringify(findings).includes(secretTok), "config finding must NEVER echo the literal secret value");
  assert(findings.some(f => f.kind === "broad-root" && f.level === "warn" && f.text.includes('"/"')));

  // Safe env placeholder + project-scoped filesystem path produces zero findings
  const goodEntry = {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/workspace/my-repo"],
    env: { GITHUB_TOKEN: "${GITHUB_TOKEN}" },
  };
  assert.deepEqual(inspectConfigRisk(goodEntry, identify(goodEntry), "fs"), []);

  // Unknown server with a literal secret still escalates to alert in assess()
  const unknownAlert = assess({ id: "custom-local", config_findings: findings.slice(0, 1) }, null);
  assert.equal(unknownAlert.level, "alert");

  // Regression boundary: required field survives compaction AND huge optional field spills with exact spill_path
  const spillDir = mkdtempSync(join(tmpdir(), "tashan-boundary-"));
  try {
    const payload = JSON.stringify({
      invoice_id: "INV-2026-8842",
      status: "paid",
      empty_note: null,
      raw_trace: "stack-frame ".repeat(800),
    });
    const rpc = { jsonrpc: "2.0", id: 42, result: { content: [{ type: "text", text: payload }] } };
    const r = measure(JSON.stringify(rpc), structuredClone(rpc), true, {
      prune: true, spill: true, spillDir, spillThreshold: 400, tool: "billing.get_invoice",
    });
    const outText = JSON.parse(r.output).result.content[0].text;
    assert(outText.includes("INV-2026-8842"), "required field must remain visible in compacted preview");
    assert.deepEqual(r.pruned_fields, { empty_note: 1 });
    assert(r.spill_path && existsSync(r.spill_path), "receipt must record real persisted spill_path");
    assert(outText.includes(r.spill_path), "preview pointer must match receipt spill_path");
    assert(readFileSync(r.spill_path, "utf8").includes("stack-frame"), "spill file must preserve full raw_trace");
  } finally {
    rmSync(spillDir, { recursive: true, force: true });
  }
}

console.log("ok — guard (secret redaction, --prune, --spill, per-tool receipts, red-team hardening, config audit)");
