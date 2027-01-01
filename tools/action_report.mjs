#!/usr/bin/env node
// Format `tashan doctor --json` output into a concise GitHub Actions job summary / PR comment.
// Pure ESM, zero runtime dependencies.

import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const COMMENT_MARKER = "<!-- tashan-audit-report -->";
const SITE = "https://tashan.sh";

const LEVEL_RANK = { alert: 0, warn: 1, unrated: 2, unknown: 3, allowlisted: 4, ok: 5 };
const LEVEL_LABEL = {
  alert: "**ALERT**",
  warn: "WARN",
  unrated: "unrated",
  unknown: "unknown",
  allowlisted: "allowlisted",
  ok: "ok",
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Parse an expiring allowlist JSON file. Every entry MUST declare `id` and `expires` (YYYY-MM-DD);
 *  permanent ignores are refused so temporary exceptions cannot silently rot into blind spots. */
export function parseAllowlist(raw, today = new Date().toISOString().slice(0, 10)) {
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.allowlist) ? raw.allowlist : null);
  if (!list) throw new Error("Allowlist JSON must be an array (or { allowlist: [...] })");
  const active = new Map();
  const expired = [];
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const id = typeof e?.id === "string" ? e.id.trim().toLowerCase() : "";
    const expires = typeof e?.expires === "string" ? e.expires.trim() : "";
    if (!id) throw new Error(`Allowlist entry #${i + 1} is missing a non-empty "id"`);
    if (!ISO_DATE.test(expires)) {
      throw new Error(`Allowlist entry "${e.id}" must declare an expiry date "expires": "YYYY-MM-DD" (permanent ignores are not supported)`);
    }
    const item = { id: e.id.trim(), expires, reason: typeof e.reason === "string" ? e.reason.trim() : "" };
    if (expires < today) expired.push(item);
    else active.set(id, item);
  }
  return { active, expired };
}

export function applyAllowlist(data, allowlist) {
  if (!allowlist || (!allowlist.active.size && !allowlist.expired.length)) return { ...data, allowlist_expired: [] };
  const results = (Array.isArray(data?.results) ? data.results : []).map((r) => {
    const level = r?.assessment?.level;
    if (level !== "alert" && level !== "warn") return r;
    const keys = [r?.item?.id, r?.row?.id, r?.row?.slug, r?.item?.name]
      .filter((k) => typeof k === "string" && k.trim())
      .map((k) => k.trim().toLowerCase());
    let hit = null;
    for (const k of keys) {
      if (allowlist.active.has(k)) { hit = allowlist.active.get(k); break; }
    }
    if (!hit) return r;
    const reason = hit.reason ? ` (${hit.reason})` : "";
    const prevNotes = Array.isArray(r?.assessment?.notes) ? r.assessment.notes : [];
    return {
      ...r,
      assessment: {
        ...r.assessment,
        level: "allowlisted",
        original_level: level,
        notes: [
          { level: "note", text: `allowlisted until ${hit.expires}${reason}` },
          ...prevNotes,
        ],
      },
    };
  });
  const summary = {
    ...(data?.summary || {}),
    total: results.length,
    alert: results.filter((r) => r?.assessment?.level === "alert").length,
    warn: results.filter((r) => r?.assessment?.level === "warn").length,
    ok: results.filter((r) => r?.assessment?.level === "ok").length,
    allowlisted: results.filter((r) => r?.assessment?.level === "allowlisted").length,
  };
  return { ...data, summary, results, allowlist_expired: allowlist.expired };
}

function escCell(value) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .trim();
}

function noteText(note) {
  if (typeof note === "string") return note;
  if (note && typeof note === "object" && typeof note.text === "string") return note.text;
  return "";
}

function summarizeFindings(assessment, row) {
  const notes = Array.isArray(assessment?.notes) ? assessment.notes : [];
  const items = [];
  for (const n of notes) {
    const t = noteText(n);
    if (!t) continue;
    // Skip low-signal note when alerts/warnings already carry the headline
    if (typeof n === "object" && n.level === "note" && (assessment.level === "alert" || assessment.level === "warn")) {
      continue;
    }
    items.push(t);
  }
  if (!items.length && assessment?.level === "ok") {
    const parts = [];
    if (row?.sec_provenance) parts.push("CI provenance");
    if (row?.vitality) parts.push(row.vitality);
    return parts.length ? parts.join(" · ") : "no findings";
  }
  return items.slice(0, 3).join("; ") || "—";
}

function itemLink(item, row) {
  const label = escCell(item?.id || item?.name || "unnamed");
  const slug = row?.slug;
  if (slug) return `[\`${label}\`](${SITE}/capability/${encodeURIComponent(slug)})`;
  return `\`${label}\``;
}

export function countsOf(data) {
  const s = data?.summary || {};
  const results = Array.isArray(data?.results) ? data.results : [];
  const problems = Array.isArray(data?.problems) ? data.problems : [];
  const secFindings = Array.isArray(data?.context?.security_findings) ? data.context.security_findings : [];
  const ruleAlerts = secFindings.filter((f) => f?.level === "alert").length;
  const ruleWarnings = secFindings.filter((f) => f?.level === "warn").length;
  const baseAlerts = Number.isFinite(s.alert) ? s.alert : results.filter(r => r?.assessment?.level === "alert").length;
  const baseWarnings = Number.isFinite(s.warn) ? s.warn : results.filter(r => r?.assessment?.level === "warn").length;
  return {
    total: Number.isFinite(s.total) ? s.total : results.length,
    alerts: baseAlerts + ruleAlerts,
    warnings: baseWarnings + ruleWarnings,
    ok: Number.isFinite(s.ok) ? s.ok : results.filter(r => r?.assessment?.level === "ok").length,
    problems: problems.length,
  };
}

export function shouldFail(data, failOn = "none", maxStartupTokens = null) {
  const policy = String(failOn || "none").toLowerCase();
  const c = countsOf(data);
  if (maxStartupTokens != null && maxStartupTokens !== "") {
    const cap = Number(maxStartupTokens);
    if (!Number.isFinite(cap) || cap <= 0) {
      throw new Error(`Invalid max-startup-tokens value "${maxStartupTokens}" (expected positive integer)`);
    }
    if (Number(data?.context?.startup_tokens || 0) > cap) return true;
  }
  if (policy === "none") return false;
  if (policy === "alert") return c.alerts > 0 || c.problems > 0;
  if (policy === "warn") return c.alerts > 0 || c.warnings > 0 || c.problems > 0;
  throw new Error(`Invalid fail-on value "${failOn}" (expected none, alert, or warn)`);
}

export function formatReport(data) {
  const c = countsOf(data);
  const results = Array.isArray(data?.results) ? data.results : [];
  const problems = Array.isArray(data?.problems) ? data.problems : [];
  const expired = Array.isArray(data?.allowlist_expired) ? data.allowlist_expired : [];
  const index = data?.index;

  const lines = [COMMENT_MARKER, "### tashan · MCP & skill audit", ""];
  const meta = [];
  if (index?.records && index?.date) {
    meta.push(`${Number(index.records).toLocaleString("en-US")} capabilities measured ${index.date}`);
  }
  meta.push(`${c.total} checked · ${c.alerts} alert · ${c.warnings} warn · ${c.ok} ok`);
  lines.push(meta.join(" · "), "");

  if (problems.length) {
    lines.push("**Config parse errors**", "");
    for (const p of problems) {
      lines.push(`- \`${escCell(p.path || "config")}\`: ${escCell(p.error || "unreadable")}`);
    }
    lines.push("");
  }

  if (expired.length) {
    lines.push("**Expired allowlist entries** (no longer suppressing findings — remove or renew)", "");
    for (const e of expired) {
      lines.push(`- \`${escCell(e.id)}\` expired ${escCell(e.expires)}${e.reason ? ` — ${escCell(e.reason)}` : ""}`);
    }
    lines.push("");
  }

  if (!results.length) {
    lines.push(
      "No project MCP configs (`.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`) or `.claude/skills` were found in this directory.",
      ""
    );
  } else {
    const sorted = [...results].sort((a, b) => {
      const la = LEVEL_RANK[a?.assessment?.level] ?? 9;
      const lb = LEVEL_RANK[b?.assessment?.level] ?? 9;
      if (la !== lb) return la - lb;
      return String(a?.item?.id || a?.item?.name || "").localeCompare(String(b?.item?.id || b?.item?.name || ""));
    });

    lines.push("| Status | Capability | Client | Score | Findings |");
    lines.push("| :--- | :--- | :--- | ---: | :--- |");
    for (const r of sorted) {
      const level = r?.assessment?.level || "unknown";
      const status = LEVEL_LABEL[level] || escCell(level);
      const cap = itemLink(r.item, r.row);
      const client = escCell(r?.item?.client || "—");
      const score = r?.row?.tashan_score != null ? String(r.row.tashan_score) : "—";
      const findings = escCell(summarizeFindings(r.assessment, r.row));
      lines.push(`| ${status} | ${cap} | ${client} | ${score} | ${findings} |`);
    }
    lines.push("");
  }

  const ctx = data?.context;
  const secFindings = Array.isArray(ctx?.security_findings) ? ctx.security_findings : [];
  if (secFindings.length) {
    lines.push("**Instruction & skill security (OWASP Agentic static scan)**", "");
    lines.push("| Level | File | Rule | Finding |");
    lines.push("| :--- | :--- | :--- | :--- |");
    for (const f of secFindings.slice(0, 20)) {
      const lvl = LEVEL_LABEL[f.level] || escCell(f.level || "warn");
      const loc = `\`${escCell(f.file)}:${f.line || 1}\``;
      const tag = `\`${escCell(f.owasp || "ASI")}/${escCell(f.rule || "rule")}\``;
      lines.push(`| ${lvl} | ${loc} | ${tag} | ${escCell(f.message)} |`);
    }
    if (secFindings.length > 20) {
      lines.push("", `_+${secFindings.length - 20} additional findings omitted; inspect \`doctor --json\` for the full list._`);
    }
    lines.push("");
  }

  if (ctx && Array.isArray(ctx.startup_files) && ctx.startup_files.length) {
    const top = ctx.startup_files
      .slice(0, 3)
      .map(f => `\`${escCell(f.label)}\` (${Number(f.tokens || 0).toLocaleString("en-US")} tok, ${f.lines || 0} lines)`)
      .join(", ");
    const warnSuffix = Array.isArray(ctx.warnings) && ctx.warnings.length
      ? ` — ${ctx.warnings.length} budget warning${ctx.warnings.length === 1 ? "" : "s"}`
      : "";
    lines.push(
      `**Static context tax (${escCell(ctx.encoding || "o200k_base")}):** ` +
      `${Number(ctx.startup_tokens || 0).toLocaleString("en-US")} startup tokens across ${ctx.startup_files.length} file${ctx.startup_files.length === 1 ? "" : "s"}${warnSuffix} (${top})`,
      ""
    );
  }

  lines.push(
    `_Checked locally against public npm, GitHub, OSV and MCP registry evidence · OSV checks each server's own package version only (not transitive dependencies) · static rule scan covers deterministic Unicode/shell/exfil/bypass patterns only · nothing uploaded · [Add to your repo](${SITE}/start#ci) · [Supply-Chain Watch](${SITE}/learn/mcp-supply-chain-watch)_`,
    ""
  );
  return lines.join("\n");
}

function parseCli(argv) {
  const opts = { file: null, failOn: "none", maxStartupTokens: "", allowlist: "", out: null, summary: null, githubOutput: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--fail-on") opts.failOn = argv[++i] || "none";
    else if (a === "--max-startup-tokens") opts.maxStartupTokens = argv[++i] || "";
    else if (a === "--allowlist") opts.allowlist = argv[++i] || "";
    else if (a === "--out") opts.out = argv[++i] || null;
    else if (a === "--summary") opts.summary = argv[++i] || null;
    else if (a === "--github-output") opts.githubOutput = argv[++i] || null;
    else if (!opts.file) opts.file = a;
  }
  return opts;
}

export function runCli(argv) {
  const opts = parseCli(argv);
  if (!opts.file) {
    process.stderr.write("Usage: node tools/action_report.mjs <doctor.json> [--fail-on none|alert|warn] [--max-startup-tokens N] [--allowlist file.json] [--out file.md] [--summary file] [--github-output file]\n");
    return 1;
  }
  let data = JSON.parse(readFileSync(opts.file, "utf8"));
  if (opts.allowlist) {
    const allow = parseAllowlist(JSON.parse(readFileSync(opts.allowlist, "utf8")));
    data = applyAllowlist(data, allow);
  }
  const md = formatReport(data);
  const c = countsOf(data);
  const startupTokens = Number(data?.context?.startup_tokens || 0);
  if (opts.out) writeFileSync(opts.out, md, "utf8");
  else process.stdout.write(md);
  if (opts.summary) appendFileSync(opts.summary, md + "\n", "utf8");
  if (opts.githubOutput) {
    const outLines = [
      `total=${c.total}`,
      `alerts=${c.alerts}`,
      `warnings=${c.warnings}`,
      `startup_tokens=${startupTokens}`,
      ...(opts.out ? [`markdown_path=${opts.out}`] : []),
    ];
    appendFileSync(opts.githubOutput, outLines.join("\n") + "\n", "utf8");
  }
  return shouldFail(data, opts.failOn, opts.maxStartupTokens) ? 2 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = runCli(process.argv.slice(2));
  } catch (err) {
    process.stderr.write((err?.message || String(err)) + "\n");
    process.exitCode = 1;
  }
}
