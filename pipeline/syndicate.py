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
import json, os, sys, urllib.error, urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "web", "data", "capabilities.json")
BASE = "https://tashan.sh"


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
        "- uses: SerotoLabs/tashan@v0.4.1",
        "  with:",
        "    fail-on: alert",
        "    comment: true",
        "```",
        "",
        f"Full methodology and known scope limits: [{BASE}/methodology]({BASE}/methodology).",
    ])

    bsky_text = (
        f"MCP supply-chain census ({gen_date}): across {n_scan:,} scanned npm packages, "
        f"{pct_no_prov:.1f}% lack CI provenance, {n_install:,} run install scripts, and "
        f"{len(dead_off)} official reference servers are deprecated.\n\n"
        f"Check locally: npx tashan-cli doctor\n"
        f"{canonical}"
    )
    assert len(bsky_text) <= 300, f"Bluesky post too long: {len(bsky_text)} chars"

    return {
        "date": gen_date,
        "title": title,
        "canonical_url": canonical,
        "tags": ["mcp", "ai", "security", "devtools"],
        "body_markdown": body_md,
        "bluesky_text": bsky_text,
    }


def post_devto(digest, dry=False):
    key = os.environ.get("DEVTO_API_KEY", "").strip()
    payload = {
        "article": {
            "title": digest["title"],
            "published": True,
            "body_markdown": digest["body_markdown"],
            "tags": digest["tags"],
            "canonical_url": digest["canonical_url"],
        }
    }
    if dry:
        print(f"syndicate(devto): dry-run title={digest['title']!r} canonical={digest['canonical_url']}")
        return 0
    if not key:
        print("syndicate(devto): DEVTO_API_KEY not set — skipped")
        return 0
    req = urllib.request.Request(
        "https://dev.to/api/articles",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={"api-key": key, "content-type": "application/json", "user-agent": "tashan-syndicate/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            res = json.loads(r.read().decode("utf-8"))
            print("syndicate(devto): published", res.get("url", "(no url)"))
    except urllib.error.HTTPError as e:
        print(f"syndicate(devto): HTTP {e.code} — {e.read().decode('utf-8', 'replace')[:200]}")
    return 0


def post_bluesky(digest, dry=False):
    handle = os.environ.get("BSKY_HANDLE", "").strip()
    pw = os.environ.get("BSKY_APP_PASSWORD", "").strip()
    if dry:
        print(f"syndicate(bluesky): dry-run ({len(digest['bluesky_text'])} chars)\n{digest['bluesky_text']}")
        return 0
    if not handle or not pw:
        print("syndicate(bluesky): BSKY_HANDLE/BSKY_APP_PASSWORD not set — skipped")
        return 0
    # 1. Create session
    sess_req = urllib.request.Request(
        "https://bsky.social/xrpc/com.atproto.server.createSession",
        data=json.dumps({"identifier": handle, "password": pw}).encode("utf-8"),
        method="POST",
        headers={"content-type": "application/json"},
    )
    try:
        with urllib.request.urlopen(sess_req, timeout=20) as r:
            sess = json.loads(r.read().decode("utf-8"))
        rec = {
            "repo": sess["did"],
            "collection": "app.bsky.feed.post",
            "record": {
                "$type": "app.bsky.feed.post",
                "text": digest["bluesky_text"],
                "createdAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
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
        assert "50.0%" in d["body_markdown"]
        print("ok — syndicate digest & Bluesky length invariants hold")
        return 0

    raw = json.load(open(DATA, encoding="utf-8"))
    caps = raw["capabilities"]
    gen_date = (raw.get("generated_at") or datetime.now(timezone.utc).isoformat())[:10]
    digest = build_digest(caps, gen_date)
    dry = "--dry-run" in sys.argv
    if "--devto" in sys.argv or dry:
        post_devto(digest, dry=dry)
    if "--bluesky" in sys.argv or dry:
        post_bluesky(digest, dry=dry)
    return 0


if __name__ == "__main__":
    sys.exit(main())
