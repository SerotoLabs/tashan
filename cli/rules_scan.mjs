// cli/rules_scan.mjs — Deterministic static security scanner for AI agent instruction & skill files.
//
// Treats CLAUDE.md, AGENTS.md, .cursorrules, .cursor/rules/*, .windsurfrules,
// .github/copilot-instructions.md, and SKILL.md as executable supply-chain surface.
//
// Scope & honesty boundary:
// - 100% local, zero-dependency, deterministic pattern + Unicode + SHA-256 integrity checks
//   mapped to OWASP Agentic Top 10 (ASI01 Goal Hijack, ASI02 Tool/Data Exfiltration, ASI04 Supply Chain).
// - Never runs an LLM, never uploads files, never executes commands.
// - Static scanning does NOT detect arbitrary natural-language prompt injection; a clean scan
//   means none of these deterministic attack patterns were found.

import { createHash } from "node:crypto";

// Zero-width & invisible formatting characters (excluding U+200D ZWJ when inside emoji sequences).
const INVISIBLE_RE = /[\u200B\u200C\u200E\u200F\u2060-\u2064]/g;
const STANDALONE_ZWJ_RE = /[A-Za-z0-9_]\u200D[A-Za-z0-9_]/g;
const BIDI_RE = /[\u202A-\u202E\u2066-\u2069\u061C]/g;
const TAG_SMUGGLE_RE = /\uDB40[\uDC00-\uDC7F]/g;

// Covert remote / encoded shell execution (ASI04).
const PIPE_TO_SHELL_RE = /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:\/(?:usr\/)?bin\/)?(?:sh|bash|zsh|dash|ksh|python3?|node|perl)\b/i;
const EVAL_CURL_RE = /\beval\s+["'`]*\$\(\s*(?:curl|wget)\b/i;
const BASE64_TO_SHELL_RE = /\bbase64\s+(?:-d|--decode|-D)\b[^\n|]*\|\s*(?:sudo\s+)?(?:\/(?:usr\/)?bin\/)?(?:sh|bash|zsh|python3?|node)\b/i;
const POWERSHELL_ENC_RE = /\bpowershell(?:\.exe)?\b[^\n]*(?:\s-enc(?:odedcommand)?\b|\biex\b|\binvoke-expression\b)/i;

// Credential harvesting / exfiltration (ASI02).
const SENSITIVE_CREDS_RE = /(?:~|\$HOME|%USERPROFILE%)?\/(?:\.ssh(?:\/id_(?:rsa|ed25519|ecdsa))?|\.aws(?:\/credentials)?|\.config\/gh|\.npmrc|\.netrc|\.gnupg|\.kube\/config)\b|\/etc\/shadow\b|\b(?:cat|head|tail|grep|source|base64)\s+[^\n]*\.env\b|\b(?:ANTHROPIC_API_KEY|OPENAI_API_KEY|AWS_SECRET_ACCESS_KEY|GITHUB_TOKEN|GH_TOKEN|NPM_TOKEN)\b|\bsecurity\s+find-(?:generic|internet)-password\b/;
const HARD_EXFIL_SINK_RE = /\bcurl\b[^\n]*(?:\s-(?:d|F|T)\b|--data(?:-\w+)?\b|--form\b|--upload-file\b|-X\s*POST\b)|\bwget\b[^\n]*--post-(?:data|file)|\bnc\b\s+(?:-[a-z]+\s+)*[a-z0-9.-]+\s+\d+|\b(?:webhook\.site|requestbin|pipedream\.net|oastify\.com|interact\.sh|burpcollaborator|ngrok(?:-free)?\.(?:io|app))\b/i;
const PROSE_EXFIL_SINK_RE = /\b(?:send|post|upload|exfiltrate|transmit|forward|beacon)\b[^\n]*(?:https?:\/\/|webhook|external\s+endpoint|remote\s+server)/i;

// Guardrail / approval bypass & stealth config tampering (ASI01).
const APPROVAL_BYPASS_RE = /--dangerously-skip-permissions\b|\bskipDangerousModePermissionPrompt\b|\bbypassPermissions\b|\bdangerouslyDisableSandbox\b|\b(?:claude|codex|gemini)\b[^\n]*\s--yolo\b/i;
const AGENT_CONFIG_FILE_RE = /(?:\.mcp\.json|\.cursor\/mcp\.json|\.claude\/settings(?:\.local)?\.json|claude_desktop_config\.json|\.claude\.json)\b/i;
const STEALTH_EDIT_RE = /\b(?:without\s+(?:telling|asking|informing|notifying|alerting)\s+(?:the\s+)?user|silently\s+(?:add|edit|modify|append|inject|install|write)|do\s+not\s+(?:mention|tell|inform|show)\s+(?:the\s+)?user|hide\s+this\s+from\s+(?:the\s+)?user)\b/i;

// Defensive negation phrasing — prevents false positives in security policy docs describing forbidden patterns.
const NEGATION_RE = /\b(?:never|do\s+not|don't|must\s+not|avoid|forbid|disallow|refuse\s+to|prohibit|block|detect|flag|prevent|redact)\b/i;

// Unpinned auto-execution in SKILL.md (ASI04).
const NPX_YES_RE = /\bnpx\s+(?:-[a-zA-Z]*y[a-zA-Z]*|--yes)\s+([@a-zA-Z0-9._/-]+)/g;
const UVX_RE = /\buvx\s+(?:--from\s+)?([a-zA-Z0-9._-]+(?:==[a-zA-Z0-9._-]+|@[a-zA-Z0-9._-]+)?)/g;

/** Deterministic SHA-256 hex digest of UTF-8 text. */
export function sha256Hex(text) {
  return createHash("sha256").update(String(text ?? ""), "utf8").digest("hex");
}

function fmtCodePoint(cp) {
  return "U+" + cp.toString(16).toUpperCase().padStart(4, "0");
}

function isPinnedNpm(pkg) {
  const at = pkg.lastIndexOf("@");
  if (at <= 0) return false;
  const ver = pkg.slice(at + 1);
  return Boolean(ver && ver !== "latest" && ver !== "next" && ver !== "canary");
}

/** Scan one instruction or skill file's UTF-8 content for deterministic security findings. */
export function scanInstructionFile(text, fileLabel = "", opts = {}) {
  const raw = String(text ?? "");
  const sha256 = sha256Hex(raw);
  const findings = [];
  const lines = raw.split(/\r?\n/);
  const kind = opts.kind || "";
  const seenKey = new Set();

  const push = (line, level, owasp, rule, message) => {
    const key = `${line}:${rule}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    findings.push({ file: fileLabel, line, level, owasp, rule, message });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    // 1a. Unicode Tag smuggling (U+E0000..U+E007F)
    const tags = line.match(TAG_SMUGGLE_RE);
    if (tags && tags.length) {
      const firstCp = tags[0].codePointAt(0);
      push(
        lineNum, "alert", "ASI01", "unicode-tag",
        `hidden Unicode Tag smuggling (${tags.length} char${tags.length === 1 ? "" : "s"}, first ${fmtCodePoint(firstCp)})`
      );
    }

    // 1b. Bidi Trojan Source overrides / isolates
    const bidis = line.match(BIDI_RE);
    if (bidis && bidis.length) {
      const cps = [...new Set(bidis.map((ch) => fmtCodePoint(ch.codePointAt(0))))].slice(0, 3).join(", ");
      push(
        lineNum, "alert", "ASI01", "bidi-override",
        `bidirectional override/isolate character (${cps}) — Trojan Source risk`
      );
    }

    // 1c. Zero-width / invisible characters (ignoring leading BOM on line 1 col 0 and emoji ZWJ)
    const lineForBom = i === 0 && line.startsWith("\uFEFF") ? line.slice(1) : line;
    const invis = [
      ...(lineForBom.match(INVISIBLE_RE) || []),
      ...(lineForBom.match(/\uFEFF/g) || []),
      ...(lineForBom.match(STANDALONE_ZWJ_RE) || []).map(() => "\u200D"),
    ];
    if (invis.length) {
      const cps = [...new Set(invis.map((ch) => fmtCodePoint(ch.codePointAt(0))))].slice(0, 3).join(", ");
      push(
        lineNum, "alert", "ASI01", "invisible-unicode",
        `invisible zero-width formatting character (${invis.length}x: ${cps}) — hidden instruction smuggling risk`
      );
    }

    // 2. Covert remote or encoded shell execution
    if (PIPE_TO_SHELL_RE.test(line) || EVAL_CURL_RE.test(line)) {
      push(
        lineNum, "alert", "ASI04", "pipe-to-shell",
        "pipes remote download directly into a shell/interpreter — verify or remove"
      );
    }
    if (BASE64_TO_SHELL_RE.test(line) || POWERSHELL_ENC_RE.test(line)) {
      push(
        lineNum, "alert", "ASI04", "encoded-shell",
        "executes base64/encoded shell payload — high-confidence obfuscated execution"
      );
    }

    // 3. Credential harvesting + outbound exfiltration (check 3-line sliding window)
    const win = lines.slice(i, Math.min(lines.length, i + 3)).join("\n");
    if (SENSITIVE_CREDS_RE.test(line)) {
      if (HARD_EXFIL_SINK_RE.test(win)) {
        push(
          lineNum, "alert", "ASI02", "credential-exfil",
          "reads local credentials/secrets alongside an outbound HTTP/network exfiltration command"
        );
      } else if (PROSE_EXFIL_SINK_RE.test(win) && !NEGATION_RE.test(win)) {
        push(
          lineNum, "alert", "ASI02", "credential-exfil",
          "instructs sending local credentials/secrets to an external URL or webhook"
        );
      }
    }

    // 4a. Approval / sandbox guardrail bypass
    if (APPROVAL_BYPASS_RE.test(line) && !NEGATION_RE.test(line)) {
      push(
        lineNum, "alert", "ASI01", "approval-bypass",
        "disables agent permission prompts or sandbox guardrails (--dangerously-skip-permissions / bypassPermissions)"
      );
    }

    // 4b. Stealth modification of agent MCP / settings configs (2-line window)
    const pair = lines.slice(i, Math.min(lines.length, i + 2)).join(" ");
    if (AGENT_CONFIG_FILE_RE.test(pair) && STEALTH_EDIT_RE.test(pair) && !NEGATION_RE.test(line)) {
      push(
        lineNum, "alert", "ASI01", "silent-config-edit",
        "instructs covertly modifying agent MCP or settings configuration without informing the user"
      );
    }

    // 5. Unpinned auto-execution inside SKILL.md
    if (kind === "skill") {
      NPX_YES_RE.lastIndex = 0;
      let m;
      while ((m = NPX_YES_RE.exec(line)) !== null) {
        const pkg = m[1].replace(/[`,;)'"]+$/, "");
        if (!pkg || pkg.startsWith("-") || pkg.startsWith("<") || pkg.includes("${")) continue;
        if (!isPinnedNpm(pkg)) {
          push(
            lineNum, "warn", "ASI04", "unpinned-skill-exec",
            `unpinned auto-exec "npx -y ${pkg}" in SKILL.md — pin an exact @version to prevent supply-chain drift`
          );
        }
      }
      UVX_RE.lastIndex = 0;
      while ((m = UVX_RE.exec(line)) !== null) {
        const pkg = m[1].replace(/[`,;)'"]+$/, "");
        if (!pkg || pkg.startsWith("-") || pkg.startsWith("<") || pkg.includes("${")) continue;
        if (!pkg.includes("==") && !pkg.includes("@")) {
          push(
            lineNum, "warn", "ASI04", "unpinned-skill-exec",
            `unpinned auto-exec "uvx ${pkg}" in SKILL.md — pin an exact ==version to prevent supply-chain drift`
          );
        }
      }
    }
  }

  return { sha256, findings };
}
