// Local daily totals and per-tool receipts for text returned by connected stdio MCP tools.
import { appendFileSync, mkdirSync, createReadStream, writeFileSync } from "node:fs";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import { compareJson, spillText, summarizePrunedFields, sanitizeReceiptLabel } from "./tokens.mjs";
import { redactSecrets } from "./guard.mjs";

const MAX_PENDING = 4096;

/** Append one per-call receipt to the local 0600 JSONL ledger.
 *  Records structural metadata only (timestamp, tool name, token counts, pruned key names,
 *  and local spill path) — never tool payload values. */
export function appendReceipt(path, entryOrBefore, after, possible, secrets = 0) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const now = new Date();
  const entry = (entryOrBefore && typeof entryOrBefore === "object")
    ? entryOrBefore
    : { before: entryOrBefore, after, possible, secrets };
  const date = entry.date || now.toLocaleDateString("en-CA");
  const safeTool = entry.tool ? sanitizeReceiptLabel(entry.tool, 128) : "";
  const rec = {
    ts: entry.ts || now.toISOString(),
    date,
    ...(safeTool ? { tool: safeTool } : {}),
    ...(entry.format ? { format: entry.format } : {}),
    before: entry.before,
    after: entry.after,
    possible: entry.possible,
  };
  if (entry.secrets) rec.secrets = entry.secrets;
  if (entry.pruned_fields && Object.keys(entry.pruned_fields).length) rec.pruned_fields = entry.pruned_fields;
  if (entry.pruned_fields_more) rec.pruned_fields_more = entry.pruned_fields_more;
  if (entry.spill_path) rec.spill_path = entry.spill_path;
  if (entry.spill_paths) rec.spill_paths = entry.spill_paths;
  if (entry.would_spill) rec.would_spill = true;
  appendFileSync(path, JSON.stringify(rec) + "\n", { mode: 0o600 });
  return rec;
}

export async function readReceipts(path) {
  const out = [];
  try {
    for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
      if (!line.trim()) continue;
      try { out.push(JSON.parse(line)); } catch { /* skip malformed trailing line */ }
    }
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  return out;
}

export async function dailySavings(path) {
  const days = new Map();
  for (const { date, before = 0, after = 0, possible = 0, secrets = 0 } of await readReceipts(path)) {
    if (!date) continue;
    const row = days.get(date) || { date, calls: 0, original: 0, returned: 0, removed: 0, available: 0, secrets: 0 };
    row.calls++;
    row.original += before;
    row.returned += after;
    row.removed += before - after;
    row.available += possible;
    row.secrets += secrets;
    days.set(date, row);
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export async function toolSavings(path) {
  const tools = new Map();
  for (const rec of await readReceipts(path)) {
    const tool = (rec.tool && sanitizeReceiptLabel(rec.tool, 128)) || "(untracked)";
    const row = tools.get(tool) || {
      tool,
      calls: 0,
      original: 0,
      returned: 0,
      removed: 0,
      available: 0,
      secrets: 0,
      spills: 0,
      _pruned: new Map(),
    };
    const before = rec.before || 0;
    const after = rec.after || 0;
    row.calls++;
    row.original += before;
    row.returned += after;
    row.removed += before - after;
    row.available += rec.possible || 0;
    row.secrets += rec.secrets || 0;
    if (rec.spill_path) row.spills++;
    if (rec.pruned_fields && typeof rec.pruned_fields === "object") {
      for (const [k, n] of Object.entries(rec.pruned_fields)) {
        const safeKey = sanitizeReceiptLabel(k) || "(empty-key)";
        row._pruned.set(safeKey, (row._pruned.get(safeKey) || 0) + (Number(n) || 0));
      }
    }
    tools.set(tool, row);
  }
  return [...tools.values()]
    .map(({ _pruned, ...row }) => {
      const { pruned_fields, pruned_fields_more } = summarizePrunedFields(_pruned, 8);
      if (Object.keys(pruned_fields).length) row.pruned_fields = pruned_fields;
      if (pruned_fields_more > 0) row.pruned_fields_more = pruned_fields_more;
      return row;
    })
    .sort((a, b) => (b.removed + b.available) - (a.removed + a.available) ||
      b.original - a.original || a.tool.localeCompare(b.tool));
}

export async function recentReceipts(path, { limit = 20, tool = null } = {}) {
  const all = await readReceipts(path);
  const filtered = tool ? all.filter(r => r.tool === tool) : all;
  const n = Math.max(1, Number(limit) || 20);
  return filtered.slice(-n).reverse();
}

function formatPrunedSummary(prunedFields, more = 0, limit = 5) {
  if (!prunedFields || typeof prunedFields !== "object") return "";
  const entries = Object.entries(prunedFields);
  if (!entries.length) return "";
  const shown = entries.slice(0, limit).map(([k, n]) => `${sanitizeReceiptLabel(k) || "(empty-key)"}(${n})`);
  const extra = Math.max(0, entries.length - limit) + (more || 0);
  if (extra > 0) shown.push(`+${extra} more`);
  return shown.join(", ");
}

/** Format one per-call before/after receipt line (used by --receipts stderr and `tashan daily --receipts`). */
export function formatReceiptLine(rec, opts = {}) {
  const parts = [];
  if (opts.prefix) parts.push(opts.prefix);
  else if (rec.ts) parts.push(sanitizeReceiptLabel(String(rec.ts).replace("T", " ").slice(0, 19) + "Z", 32));
  else if (rec.date) parts.push(sanitizeReceiptLabel(rec.date, 32));

  parts.push((rec.tool && sanitizeReceiptLabel(rec.tool, 128)) || "(untracked)");

  const before = rec.before || 0;
  const after = rec.after || 0;
  const removed = Math.max(0, before - after);
  const possible = rec.possible || 0;
  const fmt = rec.format && rec.format !== "original" ? `, ${sanitizeReceiptLabel(rec.format, 32)}` : "";

  if (removed > 0) {
    parts.push(`${before.toLocaleString()} -> ${after.toLocaleString()} tok (-${removed.toLocaleString()}${fmt})`);
  } else if (possible > 0) {
    parts.push(`${before.toLocaleString()} tok (${possible.toLocaleString()} removable in preview${fmt})`);
  } else {
    parts.push(`${before.toLocaleString()} tok (unchanged)`);
  }

  const prunedText = formatPrunedSummary(rec.pruned_fields, rec.pruned_fields_more, 5);
  if (prunedText) {
    parts.push(`${removed > 0 ? "pruned" : "would prune"}: ${prunedText}`);
  }
  if (rec.secrets > 0) {
    parts.push(`secrets: ${rec.secrets}`);
  }
  if (rec.spill_path) {
    parts.push(`spill: ${sanitizeReceiptLabel(rec.spill_path, 200)}`);
  } else if (rec.would_spill) {
    parts.push("would spill: >threshold");
  }
  return parts.join(" · ");
}

export function dailyText(days) {
  if (!days.length) return "No tool results measured yet. Connect a local MCP server with `tashan guard --apply` or `tashan wrap`.\n";
  const hasSecrets = days.some(r => r.secrets > 0);
  const columns = hasSecrets
    ? ["Date", "Calls", "Original", "Returned", "Removed", "Available", "Secrets"]
    : ["Date", "Calls", "Original", "Returned", "Removed", "Available"];
  const rows = days.map(r => {
    const base = [r.date, r.calls, r.original, r.returned, r.removed, r.available];
    if (hasSecrets) base.push(r.secrets);
    return base.map(String);
  });
  const widths = columns.map((name, i) => Math.max(name.length, ...rows.map(row => row[i].length)));
  const totalRemoved = days.reduce((n, r) => n + r.removed, 0);
  const totalAvail = days.reduce((n, r) => n + r.available, 0);
  const refTok = totalRemoved || totalAvail;
  const fmtUsd = (rate) => {
    const v = refTok * rate / 1e6;
    return v > 0 && v < 0.005 ? "<$0.01" : `~$${v.toFixed(2)}`;
  };
  const usdLine = refTok > 0
    ? `\nList-rate reference (${totalRemoved ? "removed" : "available"} ${refTok.toLocaleString()} tok): ${fmtUsd(3)} at $3/M · ${fmtUsd(15)} at $15/M.`
    : "";
  let verdictLine = "";
  if (!totalRemoved && totalAvail > 0) {
    const monthlyTok = Math.round((totalAvail / days.length) * 30);
    const m3 = monthlyTok * 3 / 1e6;
    const m15 = monthlyTok * 15 / 1e6;
    if (m3 >= 6 || m15 >= 6) {
      verdictLine = `\n30-day pace (~${monthlyTok.toLocaleString()} removable tok): Pro ($6/mo) pays for itself (~$${m3.toFixed(2)}/mo at $3/M · ~$${m15.toFixed(2)}/mo at $15/M) — https://tashan.sh/pricing`;
    } else {
      verdictLine = `\n30-day pace (~${monthlyTok.toLocaleString()} removable tok): Pro ($6/mo) does not pay for itself yet at this volume — stay on free.`;
    }
  }
  return [columns, ...rows].map(row => row.map((value, i) => value.padStart(widths[i])).join("  ")).join("\n")
    + "\nTool text · o200k_base · Available = additional tokens removable in preview mode." + usdLine + verdictLine + "\n";
}

export function toolSavingsText(tools) {
  if (!tools.length) return "No tool results measured yet. Connect a local MCP server with `tashan guard --apply` or `tashan wrap`.\n";
  const hasSecrets = tools.some(r => r.secrets > 0);
  const hasPruned = tools.some(r => r.pruned_fields && Object.keys(r.pruned_fields).length > 0);
  const previewOnly = tools.every(r => r.removed === 0);
  const columns = ["Tool", "Calls", "Original", "Returned", "Removed", "Available", "Spills"];
  if (hasSecrets) columns.push("Secrets");
  if (hasPruned) columns.push(previewOnly ? "Would prune" : "Pruned fields");
  const rows = tools.map(r => {
    const base = [sanitizeReceiptLabel(r.tool, 128) || "(untracked)", r.calls, r.original, r.returned, r.removed, r.available, r.spills].map(String);
    if (hasSecrets) base.push(String(r.secrets));
    if (hasPruned) base.push(formatPrunedSummary(r.pruned_fields, r.pruned_fields_more, 3) || "-");
    return base;
  });
  const widths = columns.map((name, i) => Math.max(name.length, ...rows.map(row => row[i].length)));
  const align = (value, i) => (i === 0 || (hasPruned && i === columns.length - 1))
    ? value.padEnd(widths[i]) : value.padStart(widths[i]);
  return [columns, ...rows].map(row => row.map(align).join("  ").trimEnd()).join("\n")
    + "\nPer-tool rollup · o200k_base · Run `tashan daily --receipts` for individual calls and spill paths.\n";
}

export function receiptsText(receipts) {
  if (!receipts.length) return "No matching tool receipts recorded yet.\n";
  return receipts.map(r => formatReceiptLine(r)).join("\n")
    + "\nPer-call receipts · o200k_base · Key names and spill paths only (payload values are never logged).\n";
}

const parse = line => { try { return JSON.parse(line); } catch { return null; } };

/** Measure (and when permitted, transform) one JSON-RPC MCP tool response line.
 *  Security (secret redaction) ALWAYS applies on the wire even in free mode; token reduction
 *  applies live with Pro and records `possible` savings in free mode. */
export function measure(line, msg, pro, optsOrTable = false) {
  const opts = typeof optsOrTable === "boolean" ? { table: optsOrTable } : (optsOrTable || {});
  const table = Boolean(opts.table);
  const prune = Boolean(opts.prune);
  const redact = Boolean(opts.redact);
  const spill = Boolean(opts.spill);
  const spillDir = opts.spillDir || null;
  const spillThreshold = opts.spillThreshold || 4000;
  const tool = typeof opts.tool === "string" && opts.tool ? sanitizeReceiptLabel(opts.tool, 128) : null;

  if (msg.error || msg.result?.isError || !Array.isArray(msg.result?.content)) return null;
  let before = 0, delta = 0, matched = false, secrets = 0, mutated = false;
  let format = "original";
  let wouldSpill = false;
  let prunedOverflow = 0;
  const prunedCounts = new Map();
  const spillPaths = [];

  for (const block of msg.result.content) {
    if (block?.type !== "text" || typeof block.text !== "string") continue;
    let text = block.text;

    // 1. Security first — always free, never paywalled.
    if (redact) {
      const scrubbed = redactSecrets(text);
      if (scrubbed.count > 0) {
        secrets += scrubbed.count;
        text = scrubbed.text;
        block.text = text;
        mutated = true;
      }
    }

    // 2. JSON compression (compact, --table, --prune).
    let blockBefore = null;
    let blockAfter = null;
    let candidate = text;
    if (/^\s*(?:\[|\{)/.test(text)) {
      try {
        const value = compareJson(text, { table, prune });
        matched = true;
        blockBefore = value.report.before;
        blockAfter = value.report.after;
        candidate = value.output;
        if (value.report.format && value.report.format !== "original" && format !== "spilled-preview") {
          format = value.report.format;
        }
        if (value.report.pruned_fields) {
          for (const [k, n] of Object.entries(value.report.pruned_fields)) {
            prunedCounts.set(k, (prunedCounts.get(k) || 0) + n);
          }
        }
        if (value.report.pruned_fields_more) prunedOverflow += value.report.pruned_fields_more;
      } catch { /* non-JSON text falls through to spill check */ }
    }

    // 3. Oversized payload spill-to-file pointer (optional --spill).
    // When spilling, persist the secret-redacted FULL `text` (so pruned/base64 data remains
    // recoverable locally) while using the compact `candidate` for the inline preview.
    if (spill) {
      const id = Date.now().toString(36) + "-" + randomBytes(6).toString("hex");
      const targetPath = spillDir ? join(spillDir, `${id}.txt`) : `/tmp/tashan-spill-${id}.txt`;
      const sp = spillText(candidate, targetPath, spillThreshold, 2400, 800, Buffer.byteLength(text, "utf8"));
      if (blockBefore === null && sp.spilled) blockBefore = sp.report.before;
      if (sp.spilled) {
        matched = true;
        format = "spilled-preview";
        if (pro && spillDir) {
          mkdirSync(spillDir, { recursive: true, mode: 0o700 });
          writeFileSync(targetPath, text, { mode: 0o600, flag: "wx" });
          spillPaths.push(targetPath);
        } else {
          wouldSpill = true;
        }
        candidate = sp.output;
        blockAfter = sp.report.after;
      }
    }

    if (blockBefore !== null) {
      const saved = candidate === text ? 0 : Math.max(0, blockBefore - (blockAfter ?? blockBefore));
      before += blockBefore;
      delta += saved;
      if (pro && candidate !== text && saved > 0) {
        block.text = candidate;
        mutated = true;
      }
    }
  }

  if (!matched && !secrets) return null;
  let output = line;
  if (mutated) {
    if (!redact && !prune && !spill && delta) {
      // Exact-JSON pass-through check when neither redaction nor lossy pruning is active.
      const compactEnvelope = line.replace(/"(?:\\[\s\S]|[^"\\])*"|[ \t\r\n]+/g, m => m.startsWith('"') ? m : "");
      if (JSON.stringify(JSON.parse(line)) !== compactEnvelope) return null;
    }
    output = JSON.stringify(msg);
  }
  const { pruned_fields, pruned_fields_more } = summarizePrunedFields(prunedCounts, 20, prunedOverflow);
  const res = {
    output,
    before,
    after: pro ? before - delta : before,
    possible: pro ? 0 : delta,
    secrets,
    format,
  };
  if (tool) res.tool = tool;
  if (Object.keys(pruned_fields).length) res.pruned_fields = pruned_fields;
  if (pruned_fields_more > 0) res.pruned_fields_more = pruned_fields_more;
  if (spillPaths.length === 1) res.spill_path = spillPaths[0];
  else if (spillPaths.length > 1) { res.spill_path = spillPaths[0]; res.spill_paths = spillPaths; }
  if (wouldSpill && !spillPaths.length) res.would_spill = true;
  return res;
}

function writeLine(stream, line) {
  return new Promise((resolve, reject) => {
    stream.write(line + "\n", err => err ? reject(err) : resolve());
  });
}

export async function wrapServer(command, args, { path, table, prune = false, redact = false, spill = false, receipts = false, spillDir, getPro }) {
  const env = { ...process.env };
  delete env.TASHAN_KEY;
  const child = spawn(command, args, { stdio: ["pipe", "pipe", "inherit"], env });
  const pending = new Map();
  const onSignal = () => child.kill("SIGTERM");
  process.once("SIGTERM", onSignal);
  process.once("SIGINT", onSignal);
  const incoming = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const outgoing = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const forward = async () => {
    for await (const line of incoming) {
      const msg = parse(line);
      if (msg?.method === "tools/call" && msg.id != null) {
        if (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value);
        const name = (typeof msg.params?.name === "string" && sanitizeReceiptLabel(msg.params.name, 128)) || "unknown";
        pending.set(msg.id, name);
      }
      await writeLine(child.stdin, line);
    }
    child.stdin.end();
  };
  const send = async () => {
    for await (const line of outgoing) {
      const msg = parse(line);
      let result = null;
      if (msg && !msg.method && pending.has(msg.id)) {
        const tool = pending.get(msg.id);
        pending.delete(msg.id);
        result = measure(line, msg, await getPro(), { table, prune, redact, spill, spillDir, tool });
      }
      await writeLine(process.stdout, result ? result.output : line);
      if (result) {
        let rec = null;
        try { rec = appendReceipt(path, result); }
        catch (err) { process.stderr.write("Could not record daily usage: " + err.message + "\n"); }
        if (receipts) {
          process.stderr.write(formatReceiptLine(rec || result, { prefix: "tashan receipt" }) + "\n");
        }
      }
    }
  };
  const closed = once(child, "close");
  child.stdin.on("error", () => {}); // A child can exit before consuming its input.
  try {
    const writing = forward().catch(err => {
      if (err.code !== "EPIPE" && err.code !== "ERR_STREAM_DESTROYED") throw err;
    });
    const result = await Promise.all([closed.then(status => {
      incoming.close();
      process.stdin.pause();
      return status;
    }), writing, send()]);
    return result[0][0] ?? 1;
  } finally {
    incoming.close();
    outgoing.close();
    process.stdin.pause();
    process.removeListener("SIGTERM", onSignal);
    process.removeListener("SIGINT", onSignal);
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}
