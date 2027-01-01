#!/usr/bin/env python3
"""Daily agentic outreach & ecosystem signal radar for tashan.

Scans public, zero-auth / GitHub-token APIs for genuine high-signal opportunities:
  1. Bluesky pain-point posts (MCP token bloat, Claude Code context limits, MCP security)
  2. Hacker News stories & comments (Algolia search_by_date, last 7 days)
  3. GitHub open discussions/issues mentioning deprecated official MCP servers or MCP token cost
  4. Badge flywheel candidates (high-scoring, OSV-clear, provenance-attested rising MCP repos)

Usage:
    python3 pipeline/radar.py --selftest          # offline pure-logic tests
    python3 pipeline/radar.py --markdown          # print Markdown digest to stdout

Stdlib only. Gracefully skips any upstream API that rate-limits or times out.
"""
import html, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "web", "data", "capabilities.json")
BASE = "https://tashan.sh"

BSKY_QUERIES = [
    "claude code mcp tokens",
    "mcp context window",
    "mcp secret leak",
    "mcp.json security",
]
HN_QUERIES = [
    "mcp tokens",
    "mcp.json",
    "claude code mcp",
    "mcp security",
]
SELF_HANDLES = {"serolabs.bsky.social"}
SPAM_RE = re.compile(r"\b(airdrop|giveaway|promo code|100x|buy followers|dm me for)\b", re.I)


def _fetch_json(url, headers=None, timeout=15):
    hdrs = {"user-agent": "tashan-radar/1.0 (https://tashan.sh)"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def _clean_text(s, limit=160):
    s = html.unescape(re.sub(r"<[^>]+>", " ", str(s or "")))
    s = re.sub(r"\s+", " ", s).strip()
    if len(s) <= limit:
        return s
    return s[: limit - 1].rstrip() + "…"


def bsky_web_url(handle, uri):
    # at://did:plc:.../app.bsky.feed.post/<rkey> -> https://bsky.app/profile/<handle>/post/<rkey>
    rkey = str(uri or "").rstrip("/").split("/")[-1]
    if not handle or not rkey:
        return ""
    return f"https://bsky.app/profile/{handle}/post/{rkey}"


RELEVANCE_RE = re.compile(r"\b(mcp|mcp\.json|claude code|cursor|codex|context window|token bloat)\b", re.I)
NOISE_TITLE_RE = re.compile(r"^(bump |chore\(deps\)|new package:|maint: bump)", re.I)


def _bsky_auth_header():
    handle = os.environ.get("BSKY_HANDLE", "").strip()
    pw = os.environ.get("BSKY_APP_PASSWORD", "").strip()
    if not handle or not pw:
        return None
    try:
        req = urllib.request.Request(
            "https://bsky.social/xrpc/com.atproto.server.createSession",
            data=json.dumps({"identifier": handle, "password": pw}).encode("utf-8"),
            method="POST",
            headers={"content-type": "application/json", "user-agent": "tashan-radar/1.0"},
        )
        with urllib.request.urlopen(req, timeout=15) as r:
            tok = json.loads(r.read().decode("utf-8")).get("accessJwt")
        return {"authorization": f"Bearer {tok}"} if tok else None
    except Exception:
        return None


def scan_bluesky(queries=BSKY_QUERIES, fetcher=_fetch_json, limit_per_q=5, auth_headers=None):
    seen = set()
    hits = []
    base = "https://bsky.social/xrpc/app.bsky.feed.searchPosts?" if auth_headers else "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?"
    for q in queries:
        url = base + urllib.parse.urlencode({"q": q, "sort": "latest", "limit": str(limit_per_q)})
        try:
            data = fetcher(url, headers=auth_headers)
        except Exception:
            continue
        for post in data.get("posts") or []:
            uri = post.get("uri") or ""
            if not uri or uri in seen:
                continue
            author = (post.get("author") or {}).get("handle") or ""
            if author.lower() in SELF_HANDLES:
                continue
            rec = post.get("record") or {}
            text = _clean_text(rec.get("text") or "", 170)
            if not text or SPAM_RE.search(text) or not RELEVANCE_RE.search(text):
                continue
            seen.add(uri)
            hits.append({
                "query": q,
                "author": author,
                "created": str(rec.get("createdAt") or "")[:10],
                "likes": int(post.get("likeCount") or 0),
                "url": bsky_web_url(author, uri),
                "text": text,
            })
    hits.sort(key=lambda h: (h["created"], h["likes"]), reverse=True)
    return hits[:10]


def scan_hn(queries=HN_QUERIES, days=7, fetcher=_fetch_json):
    cutoff = int((datetime.now(timezone.utc) - timedelta(days=days)).timestamp())
    seen = set()
    hits = []
    for q in queries:
        url = (
            "https://hn.algolia.com/api/v1/search_by_date?"
            + urllib.parse.urlencode({
                "query": q,
                "numericFilters": f"created_at_i>{cutoff}",
                "hitsPerPage": "8",
            })
        )
        try:
            data = fetcher(url)
        except Exception:
            continue
        for h in data.get("hits") or []:
            oid = str(h.get("objectID") or "")
            if not oid or oid in seen:
                continue
            title = _clean_text(h.get("title") or h.get("story_title") or "", 110)
            excerpt = _clean_text(h.get("comment_text") or h.get("story_text") or title, 160)
            combined = f"{title} {excerpt}"
            if not excerpt or SPAM_RE.search(combined) or not RELEVANCE_RE.search(combined):
                continue
            seen.add(oid)
            hits.append({
                "query": q,
                "author": h.get("author") or "hn",
                "created": str(h.get("created_at") or "")[:10],
                "points": int(h.get("points") or 0),
                "url": f"https://news.ycombinator.com/item?id={oid}",
                "title": title or "(comment)",
                "text": excerpt,
            })
    hits.sort(key=lambda h: (h["points"], h["created"]), reverse=True)
    return hits[:10]


def scan_github_issues(token=None, days=14, fetcher=_fetch_json):
    since = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    headers = {"accept": "application/vnd.github+json"}
    if token:
        headers["authorization"] = f"Bearer {token}"
    queries = [
        f'is:issue is:open "mcp" ("context window" OR "token bloat" OR "too many tokens") created:>={since}',
        f'is:issue is:open "@modelcontextprotocol/server-" deprecated created:>={since}',
    ]
    seen = set()
    hits = []
    for q in queries:
        url = (
            "https://api.github.com/search/issues?"
            + urllib.parse.urlencode({"q": q, "sort": "updated", "order": "desc", "per_page": "6"})
        )
        try:
            data = fetcher(url, headers=headers)
        except Exception:
            continue
        for item in data.get("items") or []:
            html_url = item.get("html_url") or ""
            title = _clean_text(item.get("title") or "", 110)
            if not html_url or html_url in seen or "SerotoLabs/tashan" in html_url or NOISE_TITLE_RE.search(title):
                continue
            seen.add(html_url)
            repo = "/".join(html_url.split("/")[3:5]) if html_url.count("/") >= 5 else ""
            hits.append({
                "repo": repo,
                "title": title,
                "created": str(item.get("created_at") or "")[:10],
                "comments": int(item.get("comments") or 0),
                "url": html_url,
            })
    hits.sort(key=lambda h: (h["created"], h["comments"]), reverse=True)
    return hits[:8]


def pick_badge_candidates(caps, limit=10):
    """Select rising, high-craft MCP repos eligible for friendly README badge outreach."""
    out = []
    for c in caps:
        if c.get("vitality") != "active":
            continue
        score = c.get("tashan_score") or 0
        if score < 82:
            continue
        if not c.get("sec_provenance"):
            continue
        if (c.get("sec_advisory_count") or 0) > 0 or c.get("sec_install_script"):
            continue
        stars = c.get("gh_stars") or 0
        repo = (c.get("source_repo") or "").strip()
        if not repo or stars < 50 or stars > 5000:
            continue
        if repo.lower().startswith(("modelcontextprotocol/", "serotolabs/", "anthropics/", "microsoft/", "google/")):
            continue
        slug = c.get("slug") or re.sub(r"[^a-z0-9]+", "-", str(c.get("id", "")).lower()).strip("-")
        out.append({
            "name": c.get("name") or repo,
            "repo": repo,
            "score": int(round(score)),
            "stars": int(stars),
            "depth": c.get("expertise_verdict") or "—",
            "dossier": f"{BASE}/capability/{slug}.html",
            "badge": f"[![tashan]({BASE}/badge/{slug}.svg)]({BASE}/capability/{slug}.html)",
        })
    out.sort(key=lambda x: (-x["score"], -x["stars"]))
    return out[:limit]


def scan_repo_inbox(token=None, fetcher=_fetch_json):
    """Surface open external issues on SerotoLabs/tashan (excluding the rolling radar issue)."""
    headers = {"accept": "application/vnd.github+json"}
    if token:
        headers["authorization"] = f"Bearer {token}"
    try:
        items = fetcher("https://api.github.com/repos/SerotoLabs/tashan/issues?state=open&per_page=20", headers=headers)
    except Exception:
        return []
    out = []
    for it in (items or []):
        if it.get("pull_request"):
            continue
        labels = {str(lb.get("name") or "").lower() for lb in (it.get("labels") or [])}
        if "radar" in labels:
            continue
        out.append({
            "number": it.get("number"),
            "title": _clean_text(it.get("title") or "", 110),
            "author": (it.get("user") or {}).get("login") or "unknown",
            "created": str(it.get("created_at") or "")[:10],
            "url": it.get("html_url") or "",
        })
    return out


def scan_devto_comments(days=7, fetcher=_fetch_json):
    """Surface recent comments on published @serolabs Dev.to articles."""
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    try:
        arts = fetcher("https://dev.to/api/articles?username=serolabs&per_page=15")
    except Exception:
        return []
    hits = []
    for a in (arts or []):
        if not a.get("comments_count") or not a.get("id"):
            continue
        try:
            comms = fetcher(f"https://dev.to/api/comments?a_id={a['id']}")
        except Exception:
            continue

        def _walk(nodes):
            for n in (nodes or []):
                user = (n.get("user") or {}).get("username") or ""
                created = str(n.get("created_at") or "")[:10]
                if user.lower() != "serolabs" and created >= cutoff:
                    hits.append({
                        "article": _clean_text(a.get("title") or "", 80),
                        "user": user,
                        "created": created,
                        "text": _clean_text(n.get("body_html") or "", 140),
                        "url": f"{a.get('url', '')}#comment-{n.get('id_code', '')}",
                    })
                _walk(n.get("children") or [])

        _walk(comms)
    hits.sort(key=lambda x: x["created"], reverse=True)
    return hits[:10]


def scan_workflow_health(token=None, hours=36, fetcher=_fetch_json):
    """Surface failed GitHub Actions runs in the last 36 hours."""
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")
    headers = {"accept": "application/vnd.github+json"}
    if token:
        headers["authorization"] = f"Bearer {token}"
    try:
        data = fetcher("https://api.github.com/repos/SerotoLabs/tashan/actions/runs?per_page=15", headers=headers)
    except Exception:
        return []
    failed = []
    for r in (data.get("workflow_runs") or []):
        if r.get("conclusion") == "failure" and str(r.get("created_at") or "") >= cutoff:
            failed.append({
                "name": r.get("name") or "workflow",
                "created": str(r.get("created_at") or "")[:16].replace("T", " "),
                "url": r.get("html_url") or "",
            })
    return failed[:5]


def render_markdown(today, bsky_hits, hn_hits, gh_hits, badge_hits, inbox_issues=(), devto_comments=(), wf_failures=()):
    L = [
        f"# tashan Agentic Monitor & Growth Radar ({today})",
        "",
        "Daily automated inbox, pipeline health, and high-signal outreach opportunities.",
        "",
        "## 0. Automated Inbox & Pipeline Monitor",
        "",
    ]
    if inbox_issues:
        L.append(f"**Open external GitHub issues ({len(inbox_issues)})**")
        for it in inbox_issues:
            L.append(f"- **#{it['number']}** (`@{it['author']}`, {it['created']}) — [{it['title']}]({it['url']})")
    else:
        L.append("- **Open external GitHub issues:** 0 (all clear)")

    if devto_comments:
        L.append(f"\n**Recent Dev.to comments — last 7d ({len(devto_comments)})**")
        for c in devto_comments:
            L.append(f"- **{c['created']}** · `@{c['user']}` on *{c['article']}* — {c['text']} ([open]({c['url']}))")
    else:
        L.append("- **Recent Dev.to comments (7d):** 0")

    if wf_failures:
        L.append(f"\n**Workflow failures — last 36h ({len(wf_failures)})**")
        for f in wf_failures:
            L.append(f"- **{f['name']}** ({f['created']} UTC) — [inspect run]({f['url']})")
    else:
        L.append("- **Workflow health (36h):** all green")

    L.extend([
        "",
        f"## 1. Bluesky pain-point posts ({len(bsky_hits)})",
        "",
    ])
    if bsky_hits:
        for h in bsky_hits:
            L.append(f"- **{h['created']}** · `@{h['author']}` ({h['likes']} likes) — {h['text']} ([open]({h['url']}))")
    else:
        L.append("- No new matches today.")

    L.extend(["", f"## 2. Hacker News discussions — last 7d ({len(hn_hits)})", ""])
    if hn_hits:
        for h in hn_hits:
            L.append(f"- **{h['created']}** · `{h['author']}` ({h['points']} pts) — **{h['title']}**: {h['text']} ([open]({h['url']}))")
    else:
        L.append("- No new matches in the last 7 days.")

    L.extend(["", f"## 3. GitHub open issues — MCP tokens & deprecated servers ({len(gh_hits)})", ""])
    if gh_hits:
        for h in gh_hits:
            L.append(f"- **{h['created']}** · `{h['repo']}` ({h['comments']} comments) — [{h['title']}]({h['url']})")
    else:
        L.append("- No new GitHub issue matches (or rate-limited without token).")

    L.extend([
        "",
        f"## 4. Rising high-craft MCP repos for README badge flywheel ({len(badge_hits)})",
        "",
        "Criteria: `active`, `score >= 82`, signed CI provenance, 0 OSV advisories, 0 install scripts, 50–5,000 stars.",
        "",
        "| Repo | Score | Stars | Depth | Dossier |",
        "| --- | ---: | ---: | --- | --- |",
    ])
    for b in badge_hits:
        L.append(f"| [`{b['repo']}`](https://github.com/{b['repo']}) | {b['score']} | {b['stars']:,} | {b['depth']} | [dossier]({b['dossier']}) |")

    L.extend([
        "",
        "---",
        "Generated automatically by `pipeline/radar.py`.",
    ])
    return "\n".join(L) + "\n"


def _selftest():
    assert bsky_web_url("alice.bsky.social", "at://did:plc:abc/app.bsky.feed.post/3kxyz") == "https://bsky.app/profile/alice.bsky.social/post/3kxyz"
    assert _clean_text("<b>Hello   world</b>", 20) == "Hello world"

    def fake_bsky(_url, headers=None):
        return {
            "posts": [
                {"uri": "at://did:plc:1/app.bsky.feed.post/self1", "author": {"handle": "serolabs.bsky.social"},
                 "record": {"text": "our own post", "createdAt": "2026-12-28T10:00:00Z"}, "likeCount": 5},
                {"uri": "at://did:plc:2/app.bsky.feed.post/spam1", "author": {"handle": "bot.bsky.social"},
                 "record": {"text": "Free crypto airdrop giveaway!", "createdAt": "2026-12-28T10:00:00Z"}, "likeCount": 0},
                {"uri": "at://did:plc:3/app.bsky.feed.post/real1", "author": {"handle": "dev.bsky.social"},
                 "record": {"text": "Claude Code MCP responses are eating my context window", "createdAt": "2026-12-28T11:00:00Z"}, "likeCount": 3},
            ]
        }

    b = scan_bluesky(["claude code mcp"], fetcher=fake_bsky)
    assert len(b) == 1 and b[0]["author"] == "dev.bsky.social"
    assert b[0]["url"] == "https://bsky.app/profile/dev.bsky.social/post/real1"

    def fake_hn(_url, headers=None):
        return {"hits": [{"objectID": "999", "author": "alice", "title": "MCP context bloat", "points": 42, "created_at": "2026-12-27T12:00:00Z"}]}

    h = scan_hn(["mcp"], fetcher=fake_hn)
    assert len(h) == 1 and h[0]["url"] == "https://news.ycombinator.com/item?id=999"

    def fake_inbox(_url, headers=None):
        return [
            {"number": 30, "title": "[radar]", "labels": [{"name": "radar"}], "user": {"login": "bot"}, "created_at": "2026-12-28T00:00:00Z", "html_url": "https://github.com/SerotoLabs/tashan/issues/30"},
            {"number": 31, "title": "MCP install snippet omits packageArguments", "labels": [], "user": {"login": "gustavomhss"}, "created_at": "2026-12-29T21:44:00Z", "html_url": "https://github.com/SerotoLabs/tashan/issues/31"},
        ]

    inbox = scan_repo_inbox(fetcher=fake_inbox)
    assert len(inbox) == 1 and inbox[0]["number"] == 31

    sample_caps = [
        {"id": "pkg:rising-mcp", "name": "Rising MCP", "slug": "pkg-rising-mcp", "vitality": "active",
         "tashan_score": 88, "sec_provenance": 1, "sec_advisory_count": 0, "sec_install_script": None,
         "gh_stars": 420, "source_repo": "acme/rising-mcp", "expertise_verdict": "deep"},
        {"id": "pkg:flag-mcp", "name": "Flagged", "slug": "pkg-flag-mcp", "vitality": "active",
         "tashan_score": 90, "sec_provenance": 1, "sec_advisory_count": 1, "sec_install_script": None,
         "gh_stars": 300, "source_repo": "acme/flagged-mcp"},
    ]
    cands = pick_badge_candidates(sample_caps)
    assert len(cands) == 1 and cands[0]["repo"] == "acme/rising-mcp"
    md = render_markdown("2026-12-28", b, h, [], cands, inbox_issues=inbox)
    assert "dev.bsky.social" in md and "acme/rising-mcp" in md and "#31" in md
    print("ok — radar monitor, Bluesky/HN/GitHub filtering and badge candidate selection pass")
    return 0


def main():
    if "--selftest" in sys.argv:
        return _selftest()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    caps = []
    if os.path.exists(DATA):
        caps = (json.load(open(DATA, encoding="utf-8")) or {}).get("capabilities") or []
    token = os.environ.get("GITHUB_TOKEN", "").strip() or None
    inbox_issues = scan_repo_inbox(token=token)
    devto_comments = scan_devto_comments()
    wf_failures = scan_workflow_health(token=token)
    bsky_hits = scan_bluesky(auth_headers=_bsky_auth_header())
    hn_hits = scan_hn()
    gh_hits = scan_github_issues(token=token)
    badge_hits = pick_badge_candidates(caps)
    md = render_markdown(today, bsky_hits, hn_hits, gh_hits, badge_hits,
                         inbox_issues=inbox_issues, devto_comments=devto_comments, wf_failures=wf_failures)
    sys.stdout.write(md)
    return 0


if __name__ == "__main__":
    sys.exit(main())
