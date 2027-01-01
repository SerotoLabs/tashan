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

function commandSpecFor(item, row) {
  if (item.kind === "remote") {
    const url = item.url || (item.id && /^https?:\/\//i.test(item.id) ? item.id : `https://${item.id}`);
    return { serverUrl: url };
  }
  if (item.kind === "npm" && item.id) {
    const ver = item.version || row?.npm_latest_version || null;
    const pkg = ver ? `${item.id}@${ver}` : item.id;
    const extra = Array.isArray(row?.pkg_args) ? row.pkg_args.filter((x) => typeof x === "string" && x) : [];
    return { serverCommand: ["npx", "-y", pkg, ...extra] };
  }
  if (item.kind === "python" && item.id) {
    return { serverCommand: ["uvx", item.id] };
  }
  if (item.kind === "docker" && item.id) {
    return { serverCommand: ["docker", "run", item.id] };
  }
  if (item.id) return { serverCommand: [item.id] };
  return {};
}

/** Compile vetted servers into Claude Code enterprise allowlist JSON (managed-settings / allowedMcpServers). */
export function buildClaudeManagedPolicy(results, opts = {}) {
  const generatedAt = opts.now || new Date().toISOString();
  const servers = (Array.isArray(results) ? results : []).filter((r) => r?.item?.type === "server");
  const allowedMcpServers = [];
  const deniedMcpServers = [];
  const seenAllowed = new Set();
  const seenDenied = new Set();

  for (const r of servers) {
    const verdict = vetServerResult(r, opts);
    const name = r.item.name || r.item.id || "unnamed";
    const id = r.item.id || name;
    if (verdict.allowed) {
      const k = `${name}::${id}`;
      if (seenAllowed.has(k)) continue;
      seenAllowed.add(k);
      allowedMcpServers.push({
        serverName: name,
        ...commandSpecFor(r.item, r.row),
      });
    } else {
      const k = `${name}::${id}`;
      if (seenDenied.has(k)) continue;
      seenDenied.add(k);
      deniedMcpServers.push({
        serverName: name,
        id,
        reasons: verdict.reasons,
      });
    }
  }

  return {
    $comment: "Generated by tashan policy export --target claude (public evidence only; review before deploying)",
    generated_at: generatedAt,
    source: "https://tashan.sh",
    allowedMcpServers,
    deniedMcpServers,
  };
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
