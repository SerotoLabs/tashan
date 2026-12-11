// Count only the JSON payload that the caller intends to put in model context.
import { countTokens } from "gpt-tokenizer/encoding/o200k_base";
import { redactSecrets } from "./guard.mjs";

const plainText = { disallowedSpecial: new Set(), allowedSpecial: new Set() };
const MAX_LABEL_LEN = 80;
const MAX_TRACKED_KEYS = 256;
const ANSI_OSC_RE = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const ANSI_CSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const CTRL_RE = /[\x00-\x1f\x7f-\x9f]+/g;

/** Sanitize untrusted tool names and JSON key paths before logging or terminal display:
 *  strips ANSI/OSC terminal escapes and control chars, scrubs credential patterns, and caps length. */
export function sanitizeReceiptLabel(raw, maxLen = MAX_LABEL_LEN) {
  let s = String(raw ?? "")
    .replace(ANSI_OSC_RE, "")
    .replace(ANSI_CSI_RE, "")
    .replace(CTRL_RE, " ")
    .trim();
  if (!s) return "";
  s = redactSecrets(s).text;
  if (s.length > maxLen) s = s.slice(0, Math.max(1, maxLen - 1)) + "…";
  return s;
}

function asTable(value, compact) {
  if (!Array.isArray(value) || value.length < 2) return null;
  if (!value.every(row => row !== null && typeof row === "object" && !Array.isArray(row))) return null;
  const columns = Object.keys(value[0]);
  const layout = JSON.stringify(columns);
  if (!value.every(row => JSON.stringify(Object.keys(row)) === layout)) return null;
  // Round-tripping must preserve every original lexeme, including long integers,
  // duplicate keys, escapes and negative zero. Whitespace was removed lexically.
  if (JSON.stringify(value) !== compact) return null;
  return JSON.stringify({ columns, rows: value.map(row => columns.map(key => row[key])) });
}

const BASE64_URI = /^data:[^;,]+;base64,[A-Za-z0-9+/=]{256,}$/;

/** Deterministically summarize a Map<fieldPath, count> into at most `limit` keys.
 *  Uses defineProperty so key names like "__proto__" are stored safely as own data properties. */
export function summarizePrunedFields(counts, limit = 20, overflow = 0) {
  const pruned_fields = {};
  if (!counts || counts.size === 0) return { pruned_fields, pruned_fields_more: overflow || 0 };
  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [k, n] of entries.slice(0, limit)) {
    Object.defineProperty(pruned_fields, k, { value: n, enumerable: true, configurable: true, writable: true });
  }
  return { pruned_fields, pruned_fields_more: Math.max(0, entries.length - limit) + (overflow || 0) };
}

function foldPruneLog(log) {
  const rawCounts = new Map();
  let overflow = 0;
  let overflowSeen = null;
  for (let i = 0; i < log.length; i++) {
    const k = log[i];
    const prev = rawCounts.get(k);
    if (prev !== undefined) {
      rawCounts.set(k, prev + 1);
    } else if (rawCounts.size < MAX_TRACKED_KEYS) {
      rawCounts.set(k, 1);
    } else {
      if (!overflowSeen) overflowSeen = new Set();
      if (overflowSeen.size < 4096 && !overflowSeen.has(k)) {
        overflowSeen.add(k);
        overflow++;
      }
    }
  }
  const safeCounts = new Map();
  for (const [rawKey, n] of rawCounts) {
    const safe = sanitizeReceiptLabel(rawKey, MAX_LABEL_LEN) || "(empty-key)";
    safeCounts.set(safe, (safeCounts.get(safe) || 0) + n);
  }
  return { counts: safeCounts, overflow };
}

function isEmptyPruned(v) {
  return v === "" || v === null || v === undefined ||
    (Array.isArray(v) && v.length === 0) ||
    (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0);
}

function nextPath(prefix, key) {
  if (!prefix) return key.length > 256 ? key.slice(0, 256) : key;
  if (prefix.length > 256) return prefix;
  const full = `${prefix}.${key}`;
  return full.length > 256 ? full.slice(0, 256) : full;
}

/** Recursively drop empty noise fields (null, "", [], {}) from objects and collapse huge data URIs.
 *  Preserves false, 0, non-empty strings, array element order, and top-level empty arrays when
 *  dropping them would collapse the entire root object to `{}`.
 *  When `log` (an Array) is supplied, appends normalized removed key paths with O(1) rollback on
 *  empty containers (zero per-property Map allocations; key names only, never payload values). */
export function pruneValue(v, log = null, prefix = "", isRoot = true) {
  if (typeof v === "string") {
    if (BASE64_URI.test(v)) {
      if (log) log.push(prefix ? `${prefix} (base64)` : "(base64)");
      return `[omitted base64: ${v.length} chars]`;
    }
    return v;
  }
  if (Array.isArray(v)) {
    const elemPrefix = log ? (prefix.length > 256 ? prefix : `${prefix}[]`) : "";
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = pruneValue(v[i], log, elemPrefix, false);
    return out;
  }
  if (v && typeof v === "object") {
    const out = {};
    const keys = Object.keys(v);
    let emptyArrayKeys = null;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const raw = v[k];
      if (raw === null || raw === undefined || raw === "") {
        if (log) log.push(nextPath(prefix, k));
        continue;
      }
      if (typeof raw !== "object") {
        // Primitive string/number/boolean: check base64 on strings, no container rollback needed.
        if (typeof raw === "string" && BASE64_URI.test(raw)) {
          if (log) log.push(nextPath(prefix, k) + " (base64)");
          out[k] = `[omitted base64: ${raw.length} chars]`;
        } else {
          out[k] = raw;
        }
        continue;
      }
      if (Array.isArray(raw) && raw.length === 0) {
        if (isRoot) {
          if (!emptyArrayKeys) emptyArrayKeys = [];
          emptyArrayKeys.push(k);
        }
        if (log) log.push(nextPath(prefix, k));
        continue;
      }
      const path = log ? nextPath(prefix, k) : "";
      const mark = log ? log.length : 0;
      const pv = pruneValue(raw, log, path, false);
      if (isEmptyPruned(pv)) {
        if (log) {
          log.length = mark;
          log.push(path);
        }
        continue;
      }
      out[k] = pv;
    }
    // Never collapse a root response like `{"results":[],"next_cursor":null}` into `{}`:
    // preserve root empty arrays when no other field survived.
    if (isRoot && emptyArrayKeys && Object.keys(out).length === 0) {
      const restored = new Set(emptyArrayKeys);
      for (const k of emptyArrayKeys) out[k] = [];
      if (log) {
        let w = 0;
        for (let r = 0; r < log.length; r++) {
          if (!restored.has(log[r])) log[w++] = log[r];
        }
        log.length = w;
      }
    }
    return out;
  }
  return v;
}

function asTableValue(value) {
  if (!Array.isArray(value) || value.length < 2) return null;
  if (!value.every(row => row !== null && typeof row === "object" && !Array.isArray(row))) return null;
  const columns = Object.keys(value[0]);
  if (!columns.length) return null;
  const layout = JSON.stringify(columns);
  if (!value.every(row => JSON.stringify(Object.keys(row)) === layout)) return null;
  return JSON.stringify({ columns, rows: value.map(row => columns.map(key => row[key])) });
}

/** Column-wise pruned table for uniform arrays of objects (including sparse real-world arrays
 *  where only a few rows populate optional fields like `assignee` or `labels`).
 *  Drops columns empty across ALL rows while keeping sparse columns aligned in `{ columns, rows }`. */
function asPrunedTable(value, log) {
  if (!Array.isArray(value) || value.length < 2) return null;
  const first = value[0];
  if (first === null || typeof first !== "object" || Array.isArray(first)) return null;
  const origCols = Object.keys(first);
  if (!origCols.length) return null;
  for (let i = 1; i < value.length; i++) {
    const row = value[i];
    if (row === null || typeof row !== "object" || Array.isArray(row)) return null;
    const rk = Object.keys(row);
    if (rk.length !== origCols.length) return null;
    for (let j = 0; j < origCols.length; j++) {
      if (rk[j] !== origCols[j]) return null;
    }
  }
  const nRows = value.length;
  const keptCols = [];
  const colValues = [];
  for (let c = 0; c < origCols.length; c++) {
    const col = origCols[c];
    const colPath = nextPath("[]", col);
    const colMark = log ? log.length : 0;
    const vals = new Array(nRows);
    let anyNonEmpty = false;
    for (let r = 0; r < nRows; r++) {
      const raw = value[r][col];
      if (raw === null || raw === undefined || raw === "") {
        vals[r] = raw === undefined ? null : raw;
        continue;
      }
      if (typeof raw !== "object") {
        anyNonEmpty = true;
        if (typeof raw === "string" && BASE64_URI.test(raw)) {
          if (log) log.push(colPath + " (base64)");
          vals[r] = `[omitted base64: ${raw.length} chars]`;
        } else {
          vals[r] = raw;
        }
        continue;
      }
      const cellMark = log ? log.length : 0;
      const pv = pruneValue(raw, log, colPath, false);
      if (isEmptyPruned(pv)) {
        if (log) log.length = cellMark;
        vals[r] = raw;
      } else {
        anyNonEmpty = true;
        vals[r] = pv;
      }
    }
    if (!anyNonEmpty) {
      if (log) {
        log.length = colMark;
        for (let r = 0; r < nRows; r++) log.push(colPath);
      }
      continue;
    }
    keptCols.push(col);
    colValues.push(vals);
  }
  if (!keptCols.length) return null;
  const rows = new Array(nRows);
  for (let r = 0; r < nRows; r++) {
    const row = new Array(keptCols.length);
    for (let c = 0; c < keptCols.length; c++) row[c] = colValues[c][r];
    rows[r] = row;
  }
  return JSON.stringify({ columns: keptCols, rows });
}

export function compareJson(input, tableOrOpts = false) {
  const opts = typeof tableOrOpts === "boolean" ? { table: tableOrOpts, prune: false } : (tableOrOpts || {});
  const table = Boolean(opts.table);
  const prune = Boolean(opts.prune);
  const value = JSON.parse(input);
  const compact = input.replace(/"(?:\\[\s\S]|[^"\\])*"|[ \t\r\n]+/g,
    match => match.startsWith('"') ? match : "");
  const before = countTokens(input, plainText);
  let after = before, output = input, format = "original", winningLog = null;
  function compare(candidate, name, log = null) {
    if (candidate === null || candidate === output) return;
    const tokens = countTokens(candidate, plainText);
    if (tokens < after) {
      after = tokens;
      output = candidate;
      format = name;
      winningLog = log;
    }
  }
  compare(compact, "compact-json");
  if (table) compare(asTable(value, compact), "columns-and-rows");
  if (prune) {
    const pruneLog = [];
    const pruned = pruneValue(value, pruneLog, "", true);
    const prunedJson = JSON.stringify(pruned);
    compare(prunedJson, "pruned-json", pruneLog);
    if (table) {
      compare(asTableValue(pruned), "pruned-table", pruneLog);
      const tableLog = [];
      compare(asPrunedTable(value, tableLog), "pruned-table", tableLog);
    }
  }
  const report = { encoding: "o200k_base", format, before, after, saved: before - after };
  if ((format === "pruned-json" || format === "pruned-table") && winningLog && winningLog.length > 0) {
    const { counts, overflow } = foldPruneLog(winningLog);
    const { pruned_fields, pruned_fields_more } = summarizePrunedFields(counts, 20, overflow);
    if (Object.keys(pruned_fields).length) report.pruned_fields = pruned_fields;
    if (pruned_fields_more > 0) report.pruned_fields_more = pruned_fields_more;
  }
  return { output, report };
}

/** Collapse an oversized text payload into a head+tail preview pointing at a local spill file. */
export function spillText(input, spillPath, thresholdTokens = 4000, headChars = 2400, tailChars = 800, fullBytes = null) {
  const before = countTokens(input, plainText);
  if (before <= thresholdTokens || input.length <= headChars + tailChars + 200) {
    return { spilled: false, output: input, report: { encoding: "o200k_base", format: "original", before, after: before, saved: 0 } };
  }
  const bytes = fullBytes ?? Buffer.byteLength(input, "utf8");
  const omitted = input.length - headChars - tailChars;
  const candidate =
    `[Full tool output (${before} tokens, ${bytes} bytes) saved locally: ${JSON.stringify(spillPath)}]\n` +
    input.slice(0, headChars) +
    `\n… [${omitted} chars omitted — inspect the local file above if needed] …\n` +
    input.slice(-tailChars);
  const after = countTokens(candidate, plainText);
  if (after >= before) {
    return { spilled: false, output: input, report: { encoding: "o200k_base", format: "original", before, after: before, saved: 0 } };
  }
  return { spilled: true, output: candidate, report: { encoding: "o200k_base", format: "spilled-preview", before, after, saved: before - after } };
}

// Hide only runs of positive test records. Keep unknown lines, failure detail and
// nearby test names verbatim. The file path and fold markers count toward the total.
export function compareCiLog(input, path) {
  const lines = input.match(/[^\n]*\n|[^\n]+$/g) || [];
  const passing = line => {
    const text = line.replace(/\x1b\[[0-9;]*m/g, "")
      .replace(/^(?:[^\t\n]+\t[^\t\n]+\t)?\d{4}-\d\d-\d\dT[\d:.]+Z /, "").trimStart();
    return /^(?:ok(?:\s{2,}|\s+\d+\s+-\s)|PASS\s+\S|test\s+.+\s+\.\.\. ok\s*$)/.test(text)
      && !/\b(?:TODO|SKIP|WARN(?:ING)?|ERROR|FAIL(?:ED|URE)?)\b|##\[error\]/.test(text);
  };
  const parts = [];
  let hidden = 0;
  for (let i = 0; i < lines.length;) {
    const start = i;
    while (i < lines.length && passing(lines[i])) i++;
    if (i - start >= 5) {
      const count = i - start - 2;
      hidden += count;
      parts.push(lines[start], `[lines ${start + 2}–${i - 1}: ${count} passing tests folded]\n`, lines[i - 1]);
    } else {
      for (let j = start; j < i; j++) parts.push(lines[j]);
    }
    if (i < lines.length) parts.push(lines[i++]);
  }
  const before = countTokens(input, plainText);
  const candidate = hidden ? `[Full log: ${JSON.stringify(path)}]\n` + parts.join("") : input;
  const after = hidden ? countTokens(candidate, plainText) : before;
  const useFold = after < before;
  return {
    output: useFold ? candidate : input,
    report: { encoding: "o200k_base", format: useFold ? "ci-log" : "original", before,
      after: useFold ? after : before, saved: useFold ? before - after : 0,
      folded_lines: useFold ? hidden : 0 },
  };
}
