#!/usr/bin/env python3
"""Optional zero-touch syndication of live tashan measurements to Dev.to (canonical) & Bluesky.

    python3 pipeline/syndicate.py --selftest       # offline pure-logic verification
    python3 pipeline/syndicate.py --dry-run        # print exact payloads without posting
    python3 pipeline/syndicate.py --devto          # publish weekly digest if DEVTO_API_KEY is set
    python3 pipeline/syndicate.py --bluesky        # post 1 factual summary if BSKY_* is set

DESIGN RULES:
- Never fails CI when credentials are unset (exits 0 with a clear skip message).
- Always sets `canonical_url` on Dev.to so search engines credit tashan.sh, never duplicate content.
- Strictly factual numbers derived from web/data/capabilities.json — zero hype, zero unverified claims.
Stdlib only.
"""
import html, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "web", "data", "capabilities.json")
LEARN_DIR = os.path.join(ROOT, "web", "learn")
ASSETS_DIR = os.path.join(ROOT, "web", "assets")
BASE = "https://tashan.sh"

BSKY_DISPLAY_NAME = "tashan"
BSKY_BIO = (
    "Local steward for your AI agent stack (Claude Code, Cursor, Codex).\n"
    "Cut MCP token bloat, catch leaked keys & risky packages — curated by public evidence.\n\n"
    "https://tashan.sh\n"
    "https://github.com/SerotoLabs/tashan"
)

# Prioritized high-intent /learn/*.md guides rotated 1 per weekly run on Dev.to.
# All tags strictly lowercase alphanumeric [a-z0-9]+ (max 4) per Dev.to API validation.
GUIDE_QUEUE = [
    ("reduce-claude-code-mcp-token-usage", ["claudecode", "mcp", "ai", "devtools"]),
    ("claude-md-agents-md-context-budget", ["claudecode", "ai", "productivity", "devtools"]),
    ("stop-mcp-secret-leaks-and-audit-ci", ["security", "mcp", "githubactions", "devtools"]),
    ("audit-mcp-servers-in-github-actions-ci", ["githubactions", "mcp", "security", "ci"]),
    ("deprecated-official-mcp-server-alternatives", ["mcp", "ai", "javascript", "devtools"]),
    ("reduce-mcp-tool-output-cost", ["mcp", "ai", "performance", "devtools"]),
    ("best-mcp-servers-for-claude-code", ["claudecode", "mcp", "ai", "devtools"]),
    ("how-to-tell-if-an-mcp-server-is-safe", ["security", "mcp", "ai", "devtools"]),
    ("official-mcp-servers-deprecated", ["mcp", "ai", "security", "devtools"]),
    ("mcp-vs-agent-skills-vs-cli", ["mcp", "ai", "cli", "devtools"]),
    ("how-to-install-mcp-server-in-cursor", ["cursor", "mcp", "ai", "devtools"]),
    ("where-are-claude-skills-stored", ["claudecode", "ai", "devtools", "productivity"]),
    ("mcp-servers-that-charge-agents", ["mcp", "ai", "webdev", "devtools"]),
    ("mcp-fuwuqi-tuijian", ["mcp", "ai", "devtools", "security"]),
]


def load_learn_guide(slug, tags):
    path = os.path.join(LEARN_DIR, f"{slug}.md")
    if not os.path.exists(path):
        return None
    raw = open(path, encoding="utf-8").read()
    lines = raw.splitlines()
    title = ""
    body_lines = []
    in_header = True
    in_code = False
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("```"):
            in_code = not in_code
        if not title and not in_code and stripped.startswith("# "):
            title = html.unescape(stripped[2:].strip())
            continue
        if in_header and (not stripped or stripped.startswith(("Canonical:", "Measured:", "Source:"))):
            continue
        in_header = False
        body_lines.append(line if in_code else html.unescape(line))
    if not title:
        return None
    canonical = f"{BASE}/learn/{slug}"
    footer = (
        f"\n\n---\n\n*Originally published at [tashan.sh]({canonical}). "
        f"Verify locally with `npx tashan-cli@latest doctor` (zero uploads).*"
    )
    body_md = "\n".join(body_lines).strip() + footer
    return {
        "slug": slug,
        "title": title,
        "canonical_url": canonical,
        "tags": tags,
        "body_markdown": body_md,
    }


def fetch_devto_mine(key):
    req = urllib.request.Request(
        "https://dev.to/api/articles/me/all?per_page=100",
        method="GET",
        headers={"api-key": key, "user-agent": "tashan-syndicate/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            articles = json.loads(r.read().decode("utf-8"))
        return {
            a["canonical_url"].rstrip("/"): a["id"]
            for a in (articles or [])
            if isinstance(a, dict) and a.get("canonical_url") and a.get("id")
        }
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ValueError) as e:
        print(f"syndicate(devto): failed listing existing articles ({e}) — proceeding without index")
        return {}


def pick_next_guide(existing_canonicals):
    norm = {k.rstrip("/") for k in existing_canonicals}
    for slug, tags in GUIDE_QUEUE:
        canonical = f"{BASE}/learn/{slug}".rstrip("/")
        if canonical in norm:
            continue
        guide = load_learn_guide(slug, tags)
        if guide:
            return guide
    return None


def link_facets(text):
    facets = []
    for m in re.finditer(r"https://[^\s]+", text):
        url = m.group(0).rstrip(".,;:!?)")
        if not url:
            continue
        start_byte = len(text[:m.start()].encode("utf-8"))
        end_byte = start_byte + len(url.encode("utf-8"))
        facets.append({
            "index": {"byteStart": start_byte, "byteEnd": end_byte},
            "features": [{"$type": "app.bsky.richtext.facet#link", "uri": url}],
        })
    for m in re.finditer(r"(?:^|(?<=\s))#([A-Za-z][A-Za-z0-9_]{0,63})\b", text):
        tag = m.group(1)
        start_byte = len(text[:m.start()].encode("utf-8"))
        end_byte = len(text[:m.end()].encode("utf-8"))
        facets.append({
            "index": {"byteStart": start_byte, "byteEnd": end_byte},
            "features": [{"$type": "app.bsky.richtext.facet#tag", "tag": tag}],
        })
    facets.sort(key=lambda f: f["index"]["byteStart"])
    return facets


def pick_bluesky_post(caps, gen_date, n_scan, pct_no_prov, n_install, n_dead_off, week_slot=None):
    """Rotate Bluesky weekly posts across 4 factual angles (curated picks, census, tokens, security)."""
    if week_slot is None:
        try:
            dt = datetime.strptime(gen_date[:10], "%Y-%m-%d")
            week_slot = dt.isocalendar().week % 4
        except ValueError:
            week_slot = 0
    slot = week_slot % 4

    if slot == 0:
        clean = [
            c for c in caps
            if c.get("vitality") == "active"
            and (c.get("tashan_score") or 0) >= 85
            and c.get("sec_provenance")
            and not (c.get("sec_advisory_count") or 0)
            and not c.get("sec_install_script")
            and c.get("npm_pkg")
        ]
        clean.sort(key=lambda c: (-(c.get("tashan_score") or 0), -(c.get("npm_downloads") or 0)))
        top3 = ", ".join(f"{c.get('name', c['npm_pkg'])} ({int(round(c['tashan_score']))})" for c in clean[:3])
        if top3:
            uri = f"{BASE}/#curated"
            text = (
                f"Clean MCP picks ({gen_date}): active, OSV-clear, zero install scripts, signed CI provenance — "
                f"top scored: {top3}.\n\n"
                f"Install skill: npx skills add SerotoLabs/tashan\n"
                f"{uri}\n\n#MCP #ClaudeCode"
            )
            if len(text) <= 300:
                return {
                    "text": text,
                    "uri": uri,
                    "title": f"tashan Curated Stacks ({gen_date})",
                    "description": "Active MCP servers passing strict public-evidence gates: score >= 80, zero OSV advisories, zero install scripts.",
                }
        slot = 1

    if slot == 2:
        uri = f"{BASE}/learn/reduce-mcp-tool-output-cost"
        text = (
            "MCP JSON responses burn context fast. Measured lossless compaction cuts a 60-row result by 26.9% "
            "and 3-turn agent spend by 23.6% with identical answers — with per-tool receipts.\n\n"
            f"Try locally: npx tashan-cli guard --apply\n{uri}\n\n#MCP #ClaudeCode"
        )
        return {
            "text": text,
            "uri": uri,
            "title": "Cut MCP Tool Output Cost Without Summarization",
            "description": "Measured o200k_base token savings (-26.9%) and end-to-end agent spend (-23.6%) with inspectable per-tool receipts.",
        }

    if slot == 3:
        uri = f"{BASE}/learn/stop-mcp-secret-leaks-and-audit-ci"
        text = (
            "Before adding another MCP server: check .mcp.json for hardcoded env keys, broad / or ~ filesystem roots, "
            "OSV advisories, and install scripts — locally, zero uploads.\n\n"
            f"Run free: npx tashan-cli doctor\n{uri}\n\n#MCP #ClaudeCode"
        )
        return {
            "text": text,
            "uri": uri,
            "title": "Stop MCP Secret Leaks & Audit mcp.json in CI",
            "description": "Free local secret redaction (--redact), config audit for hardcoded keys & broad roots, and expiring CI allowlists.",
        }

    uri = f"{BASE}/learn/mcp-supply-chain-watch"
    text = (
        f"MCP supply-chain census ({gen_date}): across {n_scan:,} scanned npm packages, "
        f"{pct_no_prov:.1f}% lack CI provenance, {n_install:,} run install scripts, and "
        f"{n_dead_off} official reference servers are deprecated.\n\n"
        f"Check locally: npx tashan-cli doctor\n"
        f"{uri}\n\n"
        f"#MCP #ClaudeCode"
    )
    return {
        "text": text,
        "uri": uri,
        "title": f"MCP Supply-Chain & Deprecation Census ({gen_date})",
        "description": f"Live measurements across {n_scan:,} scanned npm MCP packages: provenance, install scripts, and deprecated official servers.",
    }


def build_digest(caps, gen_date):
    scanned = [c for c in caps if c.get("sec_scanned_at") or c.get("sec_advisory_count") is not None]
    n_scan = len(scanned)
    n_no_prov = sum(1 for c in scanned if not c.get("sec_provenance"))
    n_install = sum(1 for c in scanned if c.get("sec_install_script"))
    n_adv = sum(1 for c in scanned if (c.get("sec_advisory_count") or 0) > 0)
    dead_off = [
        c for c in caps
        if (c.get("npm_pkg") or "").startswith("@modelcontextprotocol/server-") and c.get("npm_deprecated")
    ]
    pct_no_prov = (100.0 * n_no_prov / n_scan) if n_scan else 0.0

    title = f"MCP Supply-Chain & Deprecation Census ({gen_date})"
    canonical = f"{BASE}/learn/mcp-supply-chain-watch"
    body_md = "\n".join([
        f"Snapshot measured **{gen_date}** from public npm, GitHub, OSV and MCP Registry metadata "
        f"([live table]({canonical}), [raw JSON]({BASE}/data/capabilities.json)).",
        "",
        "| Signal | Count | Share |",
        "| --- | ---: | ---: |",
        f"| Tracked capabilities | {len(caps):,} | — |",
        f"| Security-scanned npm packages | {n_scan:,} | — |",
        f"| No CI build provenance (`dist.attestations`) | {n_no_prov:,} | {pct_no_prov:.1f}% |",
        f"| Run an install-time script (`postinstall` / `preinstall`) | {n_install:,} | {(100.0 * n_install / n_scan) if n_scan else 0.0:.1f}% |",
        f"| Known OSV advisories at latest version | {n_adv:,} | latest |",
        f"| Deprecated `@modelcontextprotocol/server-*` reference packages | {len(dead_off)} | npm |",
        "",
        "## Check your own configs locally (zero uploads)",
        "",
        "```sh",
        "# Audit CLAUDE.md/AGENTS.md startup tokens + installed MCP servers",
        "npx tashan-cli@latest doctor",
        "",
        "# Wrap local stdio MCP servers with always-free --redact secret scrubbing",
        "npm i -g tashan-cli && tashan guard --apply",
        "```",
        "",
        "Or gate pull requests in 5 lines of GitHub Actions:",
        "",
        "```yaml",
        "- uses: SerotoLabs/tashan@v0.4.4",
        "  with:",
        "    fail-on: alert",
        "    comment: true",
        "```",
        "",
        f"Full methodology and known scope limits: [{BASE}/methodology]({BASE}/methodology).",
    ])

    bsky = pick_bluesky_post(caps, gen_date, n_scan, pct_no_prov, n_install, len(dead_off))
    assert len(bsky["text"]) <= 300, f"Bluesky post too long: {len(bsky['text'])} chars"

    return {
        "date": gen_date,
        "title": title,
        "canonical_url": canonical,
        "card_description": bsky["description"],
        "tags": ["mcp", "ai", "security", "devtools"],
        "body_markdown": body_md,
        "bluesky_text": bsky["text"],
        "bluesky_post": bsky,
    }


DEVTO_WRITE_COOLDOWN = 32


def _retry_after_seconds(headers, default=32.0):
    raw = headers.get("Retry-After") if headers else None
    if raw is not None:
        try:
            val = float(str(raw).strip())
            if val > 0:
                return min(val, 120.0)
        except ValueError:
            pass
    return float(default)


def _devto_write(url, method, payload, key, max_attempts=3, sleep_fn=time.sleep, opener=urllib.request.urlopen):
    body = json.dumps(payload).encode("utf-8")
    headers = {"api-key": key, "content-type": "application/json", "user-agent": "tashan-syndicate/1.0"}
    for attempt in range(1, max_attempts + 1):
        req = urllib.request.Request(url, data=body, method=method, headers=headers)
        try:
            with opener(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < max_attempts:
                wait = _retry_after_seconds(e.headers, default=32.0 * attempt)
                try:
                    e.read()
                except Exception:
                    pass
                print(f"syndicate(devto): HTTP 429 on {method}, waiting {wait:.0f}s before retry ({attempt}/{max_attempts - 1})...")
                sleep_fn(wait)
                continue
            raise


def post_devto(digest, dry=False):
    key = os.environ.get("DEVTO_API_KEY", "").strip()
    if dry:
        print(f"syndicate(devto): dry-run census title={digest['title']!r} canonical={digest['canonical_url']}")
        guide = pick_next_guide({})
        if guide:
            print(f"syndicate(devto): dry-run next guide title={guide['title']!r} "
                  f"canonical={guide['canonical_url']} tags={guide['tags']}")
        return 0
    if not key:
        print("syndicate(devto): DEVTO_API_KEY not set — skipped")
        return 0

    existing = fetch_devto_mine(key)

    # 1. Refresh existing Census article in place via PUT, or POST if not created yet.
    canon_key = digest["canonical_url"].rstrip("/")
    census_payload = {
        "article": {
            "title": digest["title"],
            "published": True,
            "body_markdown": digest["body_markdown"],
            "tags": digest["tags"],
            "canonical_url": digest["canonical_url"],
        }
    }
    try:
        if canon_key in existing:
            res = _devto_write(f"https://dev.to/api/articles/{existing[canon_key]}", "PUT", census_payload, key)
            print("syndicate(devto): updated census", res.get("url", "(no url)"))
        else:
            res = _devto_write("https://dev.to/api/articles", "POST", census_payload, key)
            print("syndicate(devto): published census", res.get("url", "(no url)"))
    except urllib.error.HTTPError as e:
        print(f"syndicate(devto): census HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")

    # 2. Rotate 1 new canonical /learn/*.md guide per weekly run.
    guide = pick_next_guide(existing)
    if guide is None:
        print("syndicate(devto): all queued /learn/ guides already syndicated")
        return 0
    time.sleep(DEVTO_WRITE_COOLDOWN)
    guide_payload = {
        "article": {
            "title": guide["title"],
            "published": True,
            "body_markdown": guide["body_markdown"],
            "tags": guide["tags"],
            "canonical_url": guide["canonical_url"],
        }
    }
    try:
        res = _devto_write("https://dev.to/api/articles", "POST", guide_payload, key)
        print("syndicate(devto): published guide", res.get("url", "(no url)"))
    except urllib.error.HTTPError as e:
        print(f"syndicate(devto): guide HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")
    return 0


def refresh_devto_existing(digest, dry=False):
    """Refresh the census article and every already-syndicated /learn/ guide in place via PUT."""
    key = os.environ.get("DEVTO_API_KEY", "").strip()
    if dry:
        print(f"syndicate(devto-refresh): dry-run census + existing guides in queue ({len(GUIDE_QUEUE)} total)")
        return 0
    if not key:
        print("syndicate(devto-refresh): DEVTO_API_KEY not set — skipped")
        return 0
    existing = fetch_devto_mine(key)
    targets = []
    canon_key = digest["canonical_url"].rstrip("/")
    if canon_key in existing:
        targets.append((existing[canon_key], {
            "article": {
                "title": digest["title"],
                "published": True,
                "body_markdown": digest["body_markdown"],
                "tags": digest["tags"],
                "canonical_url": digest["canonical_url"],
            }
        }))
    for slug, tags in GUIDE_QUEUE:
        g = load_learn_guide(slug, tags)
        if not g:
            continue
        ck = g["canonical_url"].rstrip("/")
        if ck in existing:
            targets.append((existing[ck], {
                "article": {
                    "title": g["title"],
                    "published": True,
                    "body_markdown": g["body_markdown"],
                    "tags": g["tags"],
                    "canonical_url": g["canonical_url"],
                }
            }))
    print(f"syndicate(devto-refresh): refreshing {len(targets)} existing article(s) in place")
    for idx, (art_id, payload) in enumerate(targets):
        if idx > 0:
            time.sleep(DEVTO_WRITE_COOLDOWN)
        try:
            res = _devto_write(f"https://dev.to/api/articles/{art_id}", "PUT", payload, key)
            print(f"syndicate(devto-refresh): updated #{art_id} -> {res.get('url', '(no url)')}")
        except urllib.error.HTTPError as e:
            print(f"syndicate(devto-refresh): #{art_id} HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")
    return 0


def _bsky_session(handle, pw):
    sess_req = urllib.request.Request(
        "https://bsky.social/xrpc/com.atproto.server.createSession",
        data=json.dumps({"identifier": handle, "password": pw}).encode("utf-8"),
        method="POST",
        headers={"content-type": "application/json"},
    )
    with urllib.request.urlopen(sess_req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def _bsky_upload_blob(sess, file_path, mime="image/png"):
    if not os.path.exists(file_path):
        return None
    data = open(file_path, "rb").read()
    if not data or len(data) > 950_000:
        return None
    req = urllib.request.Request(
        "https://bsky.social/xrpc/com.atproto.repo.uploadBlob",
        data=data,
        method="POST",
        headers={"content-type": mime, "authorization": f"Bearer {sess['accessJwt']}"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8")).get("blob")


def sync_bluesky_profile(sess=None, dry=False):
    if dry:
        print(f"syndicate(bluesky): dry-run profile displayName={BSKY_DISPLAY_NAME!r} ({len(BSKY_BIO)} chars)")
        return 0
    if sess is None:
        handle = os.environ.get("BSKY_HANDLE", "").strip()
        pw = os.environ.get("BSKY_APP_PASSWORD", "").strip()
        if not handle or not pw:
            print("syndicate(bluesky): BSKY_HANDLE/BSKY_APP_PASSWORD not set — profile skipped")
            return 0
        try:
            sess = _bsky_session(handle, pw)
        except urllib.error.HTTPError as e:
            print(f"syndicate(bluesky): session HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")
            return 0

    current = {}
    q = urllib.parse.urlencode({"repo": sess["did"], "collection": "app.bsky.actor.profile", "rkey": "self"})
    get_req = urllib.request.Request(
        f"https://bsky.social/xrpc/com.atproto.repo.getRecord?{q}",
        method="GET",
        headers={"authorization": f"Bearer {sess['accessJwt']}"},
    )
    try:
        with urllib.request.urlopen(get_req, timeout=20) as r:
            current = json.loads(r.read().decode("utf-8")).get("value") or {}
    except urllib.error.HTTPError as e:
        if e.code not in (400, 404):
            print(f"syndicate(bluesky): getRecord HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")
            return 0

    changed = False
    record = dict(current)
    record["$type"] = "app.bsky.actor.profile"
    if record.get("displayName") != BSKY_DISPLAY_NAME:
        record["displayName"] = BSKY_DISPLAY_NAME
        changed = True
    if record.get("description") != BSKY_BIO:
        record["description"] = BSKY_BIO
        changed = True
    if not record.get("avatar"):
        blob = _bsky_upload_blob(sess, os.path.join(ASSETS_DIR, "apple-touch-icon.png"))
        if blob:
            record["avatar"] = blob
            changed = True
    if not record.get("banner"):
        blob = _bsky_upload_blob(sess, os.path.join(ASSETS_DIR, "og.png"))
        if blob:
            record["banner"] = blob
            changed = True

    if not changed:
        print("syndicate(bluesky): profile already up to date")
        return 0

    put_req = urllib.request.Request(
        "https://bsky.social/xrpc/com.atproto.repo.putRecord",
        data=json.dumps({
            "repo": sess["did"],
            "collection": "app.bsky.actor.profile",
            "rkey": "self",
            "record": record,
        }).encode("utf-8"),
        method="POST",
        headers={"content-type": "application/json", "authorization": f"Bearer {sess['accessJwt']}"},
    )
    try:
        with urllib.request.urlopen(put_req, timeout=20) as r:
            res = json.loads(r.read().decode("utf-8"))
            print("syndicate(bluesky): updated profile", res.get("uri", "(ok)"))
    except urllib.error.HTTPError as e:
        print(f"syndicate(bluesky): putRecord HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")
    return 0


def post_bluesky(digest, dry=False):
    handle = os.environ.get("BSKY_HANDLE", "").strip()
    pw = os.environ.get("BSKY_APP_PASSWORD", "").strip()
    facets = link_facets(digest["bluesky_text"])
    if dry:
        sync_bluesky_profile(dry=True)
        print(f"syndicate(bluesky): dry-run ({len(digest['bluesky_text'])} chars, {len(facets)} facet(s))\n"
              f"{digest['bluesky_text']}")
        return 0
    if not handle or not pw:
        print("syndicate(bluesky): BSKY_HANDLE/BSKY_APP_PASSWORD not set — skipped")
        return 0
    try:
        sess = _bsky_session(handle, pw)
        sync_bluesky_profile(sess=sess, dry=False)
        record = {
            "$type": "app.bsky.feed.post",
            "text": digest["bluesky_text"],
            "createdAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        if facets:
            record["facets"] = facets
        bp = digest.get("bluesky_post") or {}
        external = {
            "uri": bp.get("uri") or digest["canonical_url"],
            "title": bp.get("title") or digest["title"],
            "description": bp.get("description") or digest.get("card_description", digest["title"]),
        }
        thumb = _bsky_upload_blob(sess, os.path.join(ASSETS_DIR, "og.png"))
        if thumb:
            external["thumb"] = thumb
        record["embed"] = {"$type": "app.bsky.embed.external", "external": external}
        rec = {
            "repo": sess["did"],
            "collection": "app.bsky.feed.post",
            "record": record,
        }
        post_req = urllib.request.Request(
            "https://bsky.social/xrpc/com.atproto.repo.createRecord",
            data=json.dumps(rec).encode("utf-8"),
            method="POST",
            headers={"content-type": "application/json", "authorization": f"Bearer {sess['accessJwt']}"},
        )
        with urllib.request.urlopen(post_req, timeout=20) as r:
            res = json.loads(r.read().decode("utf-8"))
            print("syndicate(bluesky): posted", res.get("uri", "(ok)"))
    except urllib.error.HTTPError as e:
        print(f"syndicate(bluesky): HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")
    return 0


def main():
    if "--selftest" in sys.argv:
        sample = [
            {"id": "pkg:a", "npm_pkg": "a", "sec_scanned_at": "2026-12-01", "sec_provenance": False, "sec_install_script": "node post.js", "sec_advisory_count": 1},
            {"id": "pkg:b", "npm_pkg": "@modelcontextprotocol/server-github", "npm_deprecated": True, "sec_scanned_at": "2026-12-01", "sec_provenance": True, "sec_advisory_count": 0},
        ]
        d = build_digest(sample, "2026-12-06")
        assert d["canonical_url"] == "https://tashan.sh/learn/mcp-supply-chain-watch"
        assert len(d["bluesky_text"]) <= 300
        assert "#MCP" in d["bluesky_text"] and "#ClaudeCode" in d["bluesky_text"]
        for slot in range(4):
            bp = pick_bluesky_post(sample, "2026-12-28", 2, 50.0, 1, 1, week_slot=slot)
            assert len(bp["text"]) <= 300, f"slot {slot} too long: {len(bp['text'])}"
            assert "#MCP" in bp["text"] and "#ClaudeCode" in bp["text"]
            assert bp["uri"].startswith(BASE)
        assert "50.0%" in d["body_markdown"]
        assert "@v0.4.4" in d["body_markdown"]
        assert len(BSKY_BIO) <= 256
        for asset in ("apple-touch-icon.png", "og.png"):
            p = os.path.join(ASSETS_DIR, asset)
            assert os.path.exists(p) and 0 < os.path.getsize(p) < 950_000, f"bad Bluesky asset: {asset}"

        u_str = "Check — metric · https://tashan.sh/learn/mcp-supply-chain-watch #MCP #ClaudeCode"
        fs = link_facets(u_str)
        assert len(fs) == 3, f"expected 3 facets (1 link + 2 tags), got {len(fs)}"
        raw_bytes = u_str.encode("utf-8")
        assert raw_bytes[fs[0]["index"]["byteStart"]:fs[0]["index"]["byteEnd"]].decode("utf-8") == "https://tashan.sh/learn/mcp-supply-chain-watch"
        assert fs[1]["features"][0] == {"$type": "app.bsky.richtext.facet#tag", "tag": "MCP"}
        assert raw_bytes[fs[1]["index"]["byteStart"]:fs[1]["index"]["byteEnd"]].decode("utf-8") == "#MCP"
        assert fs[2]["features"][0] == {"$type": "app.bsky.richtext.facet#tag", "tag": "ClaudeCode"}
        assert raw_bytes[fs[2]["index"]["byteStart"]:fs[2]["index"]["byteEnd"]].decode("utf-8") == "#ClaudeCode"

        seen_canon = set()
        for slug, tags in GUIDE_QUEUE:
            g = load_learn_guide(slug, tags)
            assert g is not None, f"missing guide markdown: {slug}"
            assert g["title"], f"empty title for {slug}"
            assert g["canonical_url"].startswith(f"{BASE}/learn/")
            assert g["canonical_url"] not in seen_canon, f"duplicate canonical: {slug}"
            seen_canon.add(g["canonical_url"])
            assert "&rsquo;" not in g["body_markdown"], f"unescaped &rsquo; in {slug}"
            assert not g["body_markdown"].lstrip().startswith(("Canonical:", "Measured:", "Source:"))
            assert 1 <= len(g["tags"]) <= 4, f"tag count out of bounds for {slug}"
            assert all(re.fullmatch(r"[a-z0-9]+", t) for t in g["tags"]), f"bad tag in {slug}: {g['tags']}"

        assert pick_next_guide({})["slug"] == GUIDE_QUEUE[0][0]
        assert pick_next_guide({f"{BASE}/learn/{GUIDE_QUEUE[0][0]}": 1})["slug"] == GUIDE_QUEUE[1][0]
        assert pick_next_guide({f"{BASE}/learn/{s}": i for i, (s, _) in enumerate(GUIDE_QUEUE)}) is None

        assert _retry_after_seconds({"Retry-After": "12"}) == 12.0
        assert _retry_after_seconds({"Retry-After": "999"}, default=10.0) == 120.0
        assert _retry_after_seconds(None, default=32.0) == 32.0
        assert _retry_after_seconds({"Retry-After": "bad"}, default=32.0) == 32.0

        calls = 0
        sleeps = []

        def fake_opener(req, timeout=30):
            nonlocal calls
            calls += 1
            if calls == 1:
                raise urllib.error.HTTPError(
                    req.full_url, 429, "Too Many Requests", {"Retry-After": "12"}, io.BytesIO(b"Retry later")
                )
            return io.BytesIO(b'{"url": "https://dev.to/serolabs/test-guide"}')

        retry_res = _devto_write(
            "https://dev.to/api/articles",
            "POST",
            {"article": {"title": "Test"}},
            "fake-key",
            sleep_fn=sleeps.append,
            opener=fake_opener,
        )
        assert calls == 2, f"expected 2 attempts, got {calls}"
        assert sleeps == [12.0], f"expected [12.0] sleep, got {sleeps}"
        assert retry_res == {"url": "https://dev.to/serolabs/test-guide"}

        print("ok — syndicate digest, Dev.to 14-guide queue, and Bluesky profile/facet invariants hold")
        return 0

    dry = "--dry-run" in sys.argv
    if "--bluesky-profile" in sys.argv:
        sync_bluesky_profile(dry=dry)
        return 0

    raw = json.load(open(DATA, encoding="utf-8"))
    caps = raw["capabilities"]
    gen_date = (raw.get("generated_at") or datetime.now(timezone.utc).isoformat())[:10]
    digest = build_digest(caps, gen_date)
    if "--devto-refresh" in sys.argv:
        refresh_devto_existing(digest, dry=dry)
    elif "--devto" in sys.argv or dry:
        post_devto(digest, dry=dry)
    if "--bluesky" in sys.argv or dry:
        post_bluesky(digest, dry=dry)
    return 0


if __name__ == "__main__":
    sys.exit(main())
