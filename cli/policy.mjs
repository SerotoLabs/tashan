// cli/policy.mjs — Native platform allowlist & lockfile compiler for AI coding agents.
//
// Compiles local MCP & instruction/skill audits (backed by tashan's public evidence) into:
//   1. Claude Code enterprise allowlist (`--target claude`, managed-mcp.json / allowedMcpServers)
//   2. Cursor Enterprise MCP Allowlist  (`--target cursor`)
//   3. Cryptographic supply-chain lock  (`--target lock`, .tashan-lock.json) + drift verification
//
// Pure functions for unit testing; zero runtime dependencies; nothing is uploaded.

function unique(arr) {
  return [...new Set(arr.filter(Boolean))];
}

function serverKey(item) {
  const scope = item?.scope || "user";
  const client = item?.client || "agent";
  const name = item?.name || item?.id || "unnamed";
  return `${client}:${scope}:${name}`;
}

/** Decide whether one audited MCP server meets policy gates. Pure function. */
export function vetServerResult(result, opts = {}) {
  const minScore = Number(opts.minScore || 0);
  const allowUnmeasured = Boolean(opts.allowUnmeasured);
  const allowInstallScripts = Boolean(opts.allowInstallScripts);
  const item = result?.item || {};
  const row = result?.row || null;
  const assessment = result?.assessment || { level: "unknown", notes: [] };
  const reasons = [];

  if (item.type !== "server") {
    return { allowed: false, reasons: ["not an MCP server entry"] };
  }

  // Config-level findings (hardcoded secrets, broad filesystem roots)
  for (const cf of (Array.isArray(item.config_findings) ? item.config_findings : [])) {
    reasons.push(cf.text || cf.kind || "config security risk");
  }

  // Public supply-chain & security evidence
  if (!row) {
    if (!allowUnmeasured) reasons.push("unmeasured in public tashan index");
  } else {
    if (String(row.sec_max_severity || "").toUpperCase() === "MALICIOUS") {
      reasons.push("listed in OSV malicious-packages database");
    }
    if (row.sec_advisory_count > 0) {
      reasons.push(`${row.sec_advisory_count} known OSV advisory(s) against current release`);
    }
    if (row.sec_install_script && !allowInstallScripts) {
      reasons.push("runs a package install-time script (postinstall/preinstall)");
    }
    if (row.gh_archived) reasons.push("source repository is archived");
    if (row.npm_deprecated) reasons.push("npm package is marked deprecated");
    if (row.registry_status === "deprecated") reasons.push("deprecated in the MCP registry");
    if (row.registry_status === "deleted") reasons.push("removed from the MCP registry");
    if (row.vitality === "abandoned") reasons.push("no recent maintenance activity (abandoned)");
    if (row.similar_official) reasons.push(`shadows official package ${row.similar_official}`);
    if (minScore > 0 && (row.tashan_score == null || Number(row.tashan_score) < minScore)) {
      reasons.push(`tashan score ${row.tashan_score ?? "unrated"} is below --min-score ${minScore}`);
    }
  }

  if (assessment.level === "alert" && reasons.length === 0) {
    for (const n of (assessment.notes || [])) {
      if (typeof n === "object" && n.level === "alert" && n.text) reasons.push(n.text);
    }
  }

  const deduped = unique(reasons);
  return { allowed: deduped.length === 0, reasons: deduped };
}

export const CLAUDE_SETTINGS_SCHEMA = "https://json.schemastore.org/claude-code-settings.json";
const CLAUDE_ALLOWED_NAME_RE = /^[a-zA-Z0-9_-]+$/;
const CLAUDE_TOP_LEVEL_KEYS = new Set([
  "$schema",
  "allowManagedMcpServersOnly",
  "allowedMcpServers",
  "deniedMcpServers",
]);

/** Build ONE single-key Claude Code matcher entry (`serverUrl` | `serverCommand` | fallback `serverName`).
 *  Per https://code.claude.com/docs/en/managed-mcp and claude-code-settings.json (`additionalProperties: false`),
 *  each entry in `allowedMcpServers` / `deniedMcpServers` MUST contain exactly ONE key. */
export function claudeRuleFor(item, row, { allowNameFallback = false } = {}) {
  if (!item || typeof item !== "object") return null;

  // Remote HTTP / SSE server → exact configured URL, or wildcard host pattern if only host is known.
  if (item.kind === "remote" || (typeof item.url === "string" && item.url.trim())) {
    const rawUrl = typeof item.url === "string" && item.url.trim()
      ? item.url.trim()
      : (item.id && /^https?:\/\//i.test(item.id)
          ? item.id
          : (item.id ? `https://${item.id}/*` : ""));
    return rawUrl ? { serverUrl: rawUrl } : null;
  }

  // Stdio server → ALWAYS prefer the exact configured [command, ...args] from the user's config,
  // because Claude Code compares `serverCommand` element-by-element in order.
  if (Array.isArray(item.command_argv) && item.command_argv.length > 0) {
    const argv = item.command_argv.map((x) => String(x)).filter((x) => x.length > 0);
    if (argv.length > 0) return { serverCommand: argv };
  }

  // Fallback synthesis when caller passes a parsed/synthetic item without `command_argv`.
  // Never invent an `@version` suffix the user didn't pin, or Claude Code's exact match would reject it.
  if (item.kind === "npm" && item.id) {
    const pkg = item.version ? `${item.id}@${item.version}` : item.id;
    const extra = Array.isArray(row?.pkg_args) ? row.pkg_args.filter((x) => typeof x === "string" && x) : [];
    return { serverCommand: ["npx", "-y", pkg, ...extra] };
  }
  if (item.kind === "python" && item.id) {
    return { serverCommand: ["uvx", item.id] };
  }
  if (item.kind === "docker" && item.id) {
    return { serverCommand: ["docker", "run", item.id] };
  }
  if (item.id) {
    return { serverCommand: [String(item.id)] };
  }

  if (allowNameFallback && typeof item.name === "string" && item.name.trim()) {
    return { serverName: item.name.trim() };
  }
  return null;
}

/** Validate a Claude Code managed MCP policy object against https://code.claude.com/docs/en/managed-mcp
 *  and https://json.schemastore.org/claude-code-settings.json (strict single-key entries). */
export function validateClaudeManagedPolicy(policy) {
  const errors = [];
  if (!policy || typeof policy !== "object" || Array.isArray(policy)) {
    return { ok: false, errors: ["policy must be a JSON object"] };
  }
  for (const k of Object.keys(policy)) {
    if (!CLAUDE_TOP_LEVEL_KEYS.has(k)) {
      errors.push(`unexpected top-level key "${k}"`);
    }
  }
  if (policy.allowManagedMcpServersOnly !== undefined && typeof policy.allowManagedMcpServersOnly !== "boolean") {
    errors.push("allowManagedMcpServersOnly must be a boolean");
  }
  for (const listName of ["allowedMcpServers", "deniedMcpServers"]) {
    const arr = policy[listName];
    if (arr === undefined) continue;
    if (!Array.isArray(arr)) {
      errors.push(`${listName} must be an array`);
      continue;
    }
    arr.forEach((entry, idx) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        errors.push(`${listName}[${idx}] must be an object`);
        return;
      }
      const keys = Object.keys(entry);
      if (keys.length !== 1) {
        errors.push(`${listName}[${idx}] must have exactly 1 key (got ${keys.length}: ${keys.join(", ")})`);
        return;
      }
      const key = keys[0];
      const val = entry[key];
      if (key === "serverCommand") {
        if (!Array.isArray(val) || val.length === 0 || val.some((x) => typeof x !== "string" || !x.length)) {
          errors.push(`${listName}[${idx}].serverCommand must be a non-empty array of non-empty strings`);
        }
      } else if (key === "serverUrl") {
        if (typeof val !== "string" || !val.trim()) {
          errors.push(`${listName}[${idx}].serverUrl must be a non-empty string`);
        }
      } else if (key === "serverName") {
        if (typeof val !== "string" || !val.trim() || val !== val.trim()) {
          errors.push(`${listName}[${idx}].serverName must be a trimmed non-empty string`);
        } else if (listName === "allowedMcpServers" && !CLAUDE_ALLOWED_NAME_RE.test(val)) {
          errors.push(`${listName}[${idx}].serverName "${val}" must match ${CLAUDE_ALLOWED_NAME_RE}`);
        }
      } else {
        errors.push(`${listName}[${idx}] has unsupported key "${key}"`);
      }
    });
  }
  return { ok: errors.length === 0, errors };
}

/** Produce human-readable review metadata (for stderr / audit logs) without polluting Claude settings JSON. */
export function explainClaudePolicyDecisions(results, opts = {}) {
  const servers = (Array.isArray(results) ? results : []).filter((r) => r?.item?.type === "server");
  const allowed = [];
  const denied = [];
  const skipped = [];
  const seenDeniedKeys = new Set();
  const seenAllowedKeys = new Set();

  // First pass: collect denied rules so a denied command/URL is never also allowed.
  for (const r of servers) {
    const verdict = vetServerResult(r, opts);
    if (verdict.allowed) continue;
    const rule = claudeRuleFor(r.item, r.row, { allowNameFallback: true });
    if (!rule) {
      skipped.push({ name: r.item.name || "unnamed", id: r.item.id || null, reasons: verdict.reasons });
      continue;
    }
    const sig = JSON.stringify(rule);
    if (seenDeniedKeys.has(sig)) continue;
    seenDeniedKeys.add(sig);
    denied.push({ name: r.item.name || r.item.id || "unnamed", id: r.item.id || null, rule, reasons: verdict.reasons });
  }

  // Second pass: collect allowed rules (strictly `serverCommand` or `serverUrl`, never `serverName`).
  for (const r of servers) {
    const verdict = vetServerResult(r, opts);
    if (!verdict.allowed) continue;
    const rule = claudeRuleFor(r.item, r.row, { allowNameFallback: false });
    if (!rule) {
      skipped.push({ name: r.item.name || "unnamed", id: r.item.id || null, reasons: ["no exact command or URL to allowlist"] });
      continue;
    }
    const sig = JSON.stringify(rule);
    if (seenDeniedKeys.has(sig) || seenAllowedKeys.has(sig)) continue;
    seenAllowedKeys.add(sig);
    allowed.push({ name: r.item.name || r.item.id || "unnamed", id: r.item.id || null, rule });
  }

  return { allowed, denied, skipped };
}

/** Compile vetted servers into strict Claude Code `managed-settings.json` JSON
 *  (`allowManagedMcpServersOnly` + single-key `allowedMcpServers` / `deniedMcpServers`). */
export function buildClaudeManagedPolicy(results, opts = {}) {
  const { allowed, denied } = explainClaudePolicyDecisions(results, opts);
  const policy = {
    $schema: CLAUDE_SETTINGS_SCHEMA,
    ...(opts.soft ? {} : { allowManagedMcpServersOnly: true }),
    allowedMcpServers: allowed.map((x) => x.rule),
    deniedMcpServers: denied.map((x) => x.rule),
  };
  const check = validateClaudeManagedPolicy(policy);
  if (!check.ok) {
    throw new Error(`Invalid Claude Code policy generated: ${check.errors.join("; ")}`);
  }
  return policy;
}

/** Compile vetted servers into Cursor Enterprise MCP Allowlist JSON. */
export function buildCursorAllowlistPolicy(results, opts = {}) {
  const generatedAt = opts.now || new Date().toISOString();
  const servers = (Array.isArray(results) ? results : []).filter((r) => r?.item?.type === "server");
  const mcpAllowlist = [];
  const excluded = [];
  const seenAllowed = new Set();
  const seenExcluded = new Set();

  for (const r of servers) {
    const verdict = vetServerResult(r, opts);
    const name = r.item.name || r.item.id || "unnamed";
    const id = r.item.id || name;
    if (verdict.allowed) {
      const k = `${name}::${id}`;
      if (seenAllowed.has(k)) continue;
      seenAllowed.add(k);
      const entry = {
        name,
        kind: r.item.kind || "unknown",
        id,
      };
      if (r.item.version || r.row?.npm_latest_version) {
        entry.version = r.item.version || r.row.npm_latest_version;
      }
      if (r.row?.tashan_score != null) entry.tashan_score = Math.round(r.row.tashan_score);
      if (r.row?.sec_provenance) entry.provenance = true;
      mcpAllowlist.push(entry);
    } else {
      const k = `${name}::${id}`;
      if (seenExcluded.has(k)) continue;
      seenExcluded.add(k);
      excluded.push({ name, id, reasons: verdict.reasons });
    }
  }

  return {
    $comment: "Generated by tashan policy export --target cursor (public evidence only; review before deploying)",
    generated_at: generatedAt,
    source: "https://tashan.sh",
    mcpAllowlist,
    excluded,
  };
}

/** Build a tamper-evident `.tashan-lock.json` pinning instruction/skill SHA-256 hashes & MCP server identities. */
export function buildLockfile({ results = [], context = null, opts = {} } = {}) {
  const generatedAt = opts.now || new Date().toISOString();
  const instructions = {};
  for (const f of (Array.isArray(context?.files) ? context.files : [])) {
    if (!f?.label || !f?.sha256) continue;
    instructions[f.label] = {
      sha256: f.sha256,
      kind: f.kind || "unknown",
      load: f.load || "startup",
      lines: Number(f.lines || 0),
      tokens: Number(f.tokens || 0),
      security_alerts: Array.isArray(f.security_findings)
        ? f.security_findings.filter((x) => x.level === "alert").length
        : 0,
    };
  }

  const servers = {};
  for (const r of (Array.isArray(results) ? results : [])) {
    if (r?.item?.type !== "server") continue;
    const key = serverKey(r.item);
    const verdict = vetServerResult(r, opts);
    servers[key] = {
      name: r.item.name || r.item.id || "unnamed",
      id: r.item.id || null,
      kind: r.item.kind || "unknown",
      client: r.item.client || "unknown",
      scope: r.item.scope || "user",
      pinned_version: r.item.version || null,
      latest_version_at_lock: r.row?.npm_latest_version || null,
      level: r.assessment?.level || "unknown",
      vetted: verdict.allowed,
      sec_install_script: Boolean(r.row?.sec_install_script),
      sec_advisory_count: Number(r.row?.sec_advisory_count || 0),
    };
  }

  return {
    schema_version: 1,
    generated_at: generatedAt,
    source: "https://tashan.sh",
    instructions,
    servers,
  };
}

/** Verify current workspace scan against a saved `.tashan-lock.json`. Pure function. */
export function verifyLockfile(lock, { results = [], context = null } = {}) {
  if (!lock || typeof lock !== "object" || lock.schema_version !== 1) {
    throw new Error("Invalid lockfile: expected schema_version 1 JSON produced by `tashan policy export --target lock`");
  }
  const drift = [];
  const lockedInstr = lock.instructions || {};
  const liveFiles = new Map();
  for (const f of (Array.isArray(context?.files) ? context.files : [])) {
    if (f?.label && f?.sha256) liveFiles.set(f.label, f);
  }

  // 1. Instruction & skill file integrity (SHA-256)
  for (const [label, expected] of Object.entries(lockedInstr)) {
    const live = liveFiles.get(label);
    if (!live) {
      drift.push({
        level: "warn",
        kind: "instruction-removed",
        target: label,
        message: `locked instruction/skill file "${label}" was removed`,
      });
      continue;
    }
    if (live.sha256 !== expected.sha256) {
      drift.push({
        level: "alert",
        kind: "instruction-modified",
        target: label,
        message: `SHA-256 changed (${String(expected.sha256).slice(0, 12)} → ${String(live.sha256).slice(0, 12)}) — inspect diff before trusting`,
      });
    }
    const liveAlerts = Array.isArray(live.security_findings)
      ? live.security_findings.filter((x) => x.level === "alert").length
      : 0;
    if (liveAlerts > Number(expected.security_alerts || 0)) {
      drift.push({
        level: "alert",
        kind: "instruction-security-regression",
        target: label,
        message: `new static security alert(s) appeared (${expected.security_alerts || 0} → ${liveAlerts})`,
      });
    }
  }
  for (const [label] of liveFiles.entries()) {
    if (!Object.prototype.hasOwnProperty.call(lockedInstr, label)) {
      drift.push({
        level: "alert",
        kind: "instruction-added",
        target: label,
        message: `untracked instruction/skill file "${label}" added since lockfile`,
      });
    }
  }

  // 2. MCP server identity, version pin & security regression
  const lockedServers = lock.servers || {};
  const liveServers = new Map();
  for (const r of (Array.isArray(results) ? results : [])) {
    if (r?.item?.type !== "server") continue;
    liveServers.set(serverKey(r.item), r);
  }

  for (const [key, expected] of Object.entries(lockedServers)) {
    const live = liveServers.get(key);
    if (!live) {
      drift.push({
        level: "warn",
        kind: "server-removed",
        target: key,
        message: `locked MCP server "${expected.name}" (${expected.id || "local"}) was removed`,
      });
      continue;
    }
    if ((live.item.id || null) !== (expected.id || null)) {
      drift.push({
        level: "alert",
        kind: "server-identity-changed",
        target: key,
        message: `MCP server "${expected.name}" changed target package (${expected.id} → ${live.item.id})`,
      });
    }
    if ((live.item.version || null) !== (expected.pinned_version || null)) {
      drift.push({
        level: "warn",
        kind: "server-pin-changed",
        target: key,
        message: `MCP server "${expected.name}" version pin changed (${expected.pinned_version || "unpinned"} → ${live.item.version || "unpinned"})`,
      });
    }
    if (!expected.sec_install_script && live.row?.sec_install_script) {
      drift.push({
        level: "alert",
        kind: "server-install-script-added",
        target: key,
        message: `MCP server "${expected.name}" (${live.item.id}) now runs an install-time script (postinstall/preinstall)`,
      });
    }
    const liveAdv = Number(live.row?.sec_advisory_count || 0);
    if (liveAdv > Number(expected.sec_advisory_count || 0)) {
      drift.push({
        level: "alert",
        kind: "server-advisory-added",
        target: key,
        message: `MCP server "${expected.name}" (${live.item.id}) gained new OSV advisory(s) (${expected.sec_advisory_count || 0} → ${liveAdv})`,
      });
    }
    if (expected.level !== "alert" && live.assessment?.level === "alert") {
      drift.push({
        level: "alert",
        kind: "server-alert-regression",
        target: key,
        message: `MCP server "${expected.name}" regressed to ALERT status`,
      });
    }
  }
  for (const [key, live] of liveServers.entries()) {
    if (!Object.prototype.hasOwnProperty.call(lockedServers, key)) {
      drift.push({
        level: "alert",
        kind: "server-added",
        target: key,
        message: `untracked MCP server "${live.item.name}" (${live.item.id || "local"}) added since lockfile`,
      });
    }
  }

  const alerts = drift.filter((d) => d.level === "alert").length;
  const warns = drift.filter((d) => d.level === "warn").length;
  return {
    ok: drift.length === 0,
    summary: { drift: drift.length, alert: alerts, warn: warns },
    drift,
  };
}

/** Build the requested policy artifact (`claude` | `cursor` | `lock`). */
export function compilePolicy({ target = "claude", results = [], context = null, opts = {} } = {}) {
  const t = String(target || "claude").toLowerCase();
  if (t === "claude") return buildClaudeManagedPolicy(results, opts);
  if (t === "cursor") return buildCursorAllowlistPolicy(results, opts);
  if (t === "lock") return buildLockfile({ results, context, opts });
  throw new Error(`Unknown policy target "${target}" (expected claude, cursor, or lock)`);
}
