#!/usr/bin/env python3
"""Reproducible longitudinal MCP supply-chain security report over tashan's public data.

Reads `web/data/lookup.json` and `data/history/*.csv.gz` (deduplicated strictly by capability `id`)
to produce verifiable counts for supply-chain research and threat reports. Zero external dependencies.

Usage:
  python3 tools/analyze_supply_chain_history.py
  python3 tools/analyze_supply_chain_history.py --json
"""

from __future__ import annotations

import argparse
import csv
import glob
import gzip
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOOKUP_PATH = ROOT / "web" / "data" / "lookup.json"
HISTORY_GLOB = str(ROOT / "data" / "history" / "*.csv.gz")


def load_unique_records(path: Path = LOOKUP_PATH) -> tuple[str, list[dict]]:
    raw = json.loads(path.read_text("utf-8"))
    seen: dict[str, dict] = {}
    for rec in raw.get("records", []):
        cid = rec.get("id")
        if not cid:
            continue
        prev = seen.get(cid)
        if prev is None or (rec.get("npm_downloads") or 0) > (prev.get("npm_downloads") or 0):
            seen[cid] = rec
    return str(raw.get("generated_at") or ""), list(seen.values())


def analyze_history(pattern: str = HISTORY_GLOB) -> dict:
    shards = sorted(glob.glob(pattern))
    if not shards:
        return {"days": 0}
    first_day = Path(shards[0]).name.replace(".csv.gz", "")
    last_day = Path(shards[-1]).name.replace(".csv.gz", "")

    # Track s5 tashan_score first vs last per capability to find sustained sharp drops
    first_s5: dict[str, tuple[str, float]] = {}
    last_s5: dict[str, tuple[str, float]] = {}
    all_caps: set[str] = set()
    for shard in shards:
        with gzip.open(shard, "rt", encoding="utf-8") as fh:
            header = fh.readline()
            if not header:
                continue
            for line in fh:
                parts = line.rstrip("\n").split(",")
                if len(parts) < 5:
                    continue
                cid, metric, raw_val, at, scorer = parts[0], parts[1], parts[2], parts[3], parts[4]
                if not cid:
                    continue
                all_caps.add(cid)
                if metric == "tashan_score" and scorer == "s5":
                    try:
                        val = float(raw_val)
                    except ValueError:
                        continue
                    if cid not in first_s5:
                        first_s5[cid] = (at, val)
                    last_s5[cid] = (at, val)

    sharp_drops = []
    for cid, (d0, v0) in first_s5.items():
        d1, v1 = last_s5[cid]
        if d0 == d1:
            continue
        delta = round(v1 - v0, 1)
        if delta <= -15.0:
            sharp_drops.append({
                "id": cid, "from_date": d0, "to_date": d1,
                "from_score": v0, "to_score": v1, "delta": delta,
            })
    sharp_drops.sort(key=lambda x: x["delta"])
    return {
        "days": len(shards),
        "first_day": first_day,
        "last_day": last_day,
        "unique_caps_observed": len(all_caps),
        "s5_tracked_caps": len(first_s5),
        "s5_sharp_drops_15pt": len(sharp_drops),
        "top_s5_drops": sharp_drops[:15],
    }


def analyze_corpus(records: list[dict]) -> dict:
    npm_recs = [r for r in records if r.get("npm_pkg")]
    scanned = [r for r in records if r.get("sec_scanned_at")]
    scanned_npm = [r for r in npm_recs if r.get("sec_scanned_at")]

    malicious = [r for r in records if str(r.get("sec_max_severity") or "").upper() == "MALICIOUS"]
    advisories = [r for r in records if (r.get("sec_advisory_count") or 0) > 0]
    install_scripts = [r for r in records if r.get("sec_install_script")]
    deprecated = [r for r in records if r.get("npm_deprecated")]
    archived = [r for r in records if r.get("gh_archived")]
    reg_deleted = [r for r in records if r.get("registry_status") == "deleted"]
    reg_deprecated = [r for r in records if r.get("registry_status") == "deprecated"]
    similar_official = [r for r in records if r.get("similar_official")]
    provenance = [r for r in scanned_npm if r.get("sec_provenance")]
    single_maintainer = [r for r in npm_recs if r.get("single_maintainer")]
    remote_content = [r for r in scanned if r.get("sec_remote_content")]

    perm_counts: dict[str, int] = defaultdict(int)
    for r in scanned:
        raw_p = r.get("sec_permissions")
        if not raw_p:
            continue
        try:
            perms = json.loads(raw_p) if isinstance(raw_p, str) else raw_p
        except json.JSONDecodeError:
            continue
        for p in perms:
            perm_counts[str(p)] += 1

    def dl_sum(xs: list[dict]) -> int:
        return sum(int(x.get("npm_downloads") or 0) for x in xs)

    def brief(xs: list[dict], limit: int = 10) -> list[dict]:
        ranked = sorted(xs, key=lambda x: int(x.get("npm_downloads") or 0), reverse=True)
        out = []
        for r in ranked[:limit]:
            out.append({
                "id": r.get("id"),
                "npm_pkg": r.get("npm_pkg"),
                "npm_downloads_wk": int(r.get("npm_downloads") or 0),
                "tashan_score": r.get("tashan_score"),
                "sec_max_severity": r.get("sec_max_severity"),
                "sec_install_script": r.get("sec_install_script"),
                "similar_official": r.get("similar_official"),
                "registry_status": r.get("registry_status"),
            })
        return out

    return {
        "counts": {
            "unique_records": len(records),
            "npm_packages": len(npm_recs),
            "sec_scanned_total": len(scanned),
            "sec_scanned_npm": len(scanned_npm),
            "ci_provenance_npm": len(provenance),
            "ci_provenance_pct_of_scanned_npm": round(100.0 * len(provenance) / len(scanned_npm), 1) if scanned_npm else 0.0,
            "single_maintainer_npm": len(single_maintainer),
            "single_maintainer_pct_of_npm": round(100.0 * len(single_maintainer) / len(npm_recs), 1) if npm_recs else 0.0,
            "malicious_osv": len(malicious),
            "with_osv_advisories": len(advisories),
            "install_scripts": len(install_scripts),
            "npm_deprecated": len(deprecated),
            "gh_archived": len(archived),
            "registry_deleted": len(reg_deleted),
            "registry_deprecated": len(reg_deprecated),
            "similar_official_name": len(similar_official),
            "remote_content_capable": len(remote_content),
        },
        "weekly_download_exposure": {
            "malicious_osv_wk": dl_sum(malicious),
            "install_scripts_wk": dl_sum(install_scripts),
            "npm_deprecated_wk": dl_sum(deprecated),
            "registry_deleted_wk": dl_sum(reg_deleted),
            "similar_official_wk": dl_sum(similar_official),
        },
        "declared_permissions": dict(sorted(perm_counts.items(), key=lambda kv: kv[1], reverse=True)),
        "top_malicious": brief(malicious, 20),
        "top_install_scripts": brief(install_scripts, 10),
        "top_deprecated_still_downloaded": brief(deprecated, 10),
        "top_registry_deleted": brief(reg_deleted, 10),
        "similar_official": brief(similar_official, 10),
    }


def render_markdown(report: dict) -> str:
    c = report["corpus"]["counts"]
    dl = report["corpus"]["weekly_download_exposure"]
    h = report["history"]
    lines = [
        "# MCP Supply-Chain Longitudinal Snapshot (tashan)",
        "",
        f"- Lookup snapshot: `{report['generated_at']}`",
        f"- Longitudinal history: **{h['days']} daily snapshots** (`{h['first_day']}` → `{h['last_day']}`), **{h['unique_caps_observed']:,}** unique capabilities observed",
        f"- Active lookup catalog: **{c['unique_records']:,}** unique capabilities ({c['npm_packages']:,} npm-backed, {c['sec_scanned_total']:,} security-scanned)",
        "",
        "## Headline Supply-Chain Findings",
        "",
        f"- **OSV-confirmed malicious packages (`MAL-*`):** **{c['malicious_osv']}** unique packages still pulling **{dl['malicious_osv_wk']:,} weekly npm downloads**",
        f"- **Install-time code execution (`postinstall`/`preinstall`):** **{c['install_scripts']}** MCP packages pulling **{dl['install_scripts_wk']:,} weekly npm downloads**",
        f"- **Deprecated npm packages still installed at scale:** **{c['npm_deprecated']}** packages pulling **{dl['npm_deprecated_wk']:,} weekly npm downloads**",
        f"- **Official MCP Registry moderation churn:** **{c['registry_deleted']:,}** deleted entries + **{c['registry_deprecated']:,}** deprecated entries",
        f"- **CI build provenance gap (`dist.attestations`):** only **{c['ci_provenance_npm']:,} / {c['sec_scanned_npm']:,} ({c['ci_provenance_pct_of_scanned_npm']}%)** of scanned npm MCP servers carry CI provenance",
        f"- **Single-maintainer concentration:** **{c['single_maintainer_npm']:,} / {c['npm_packages']:,} ({c['single_maintainer_pct_of_npm']}%)** of npm MCP servers have a single primary maintainer",
        f"- **Sustained score drops (>=15 pts on frozen `s5` scorer):** **{h['s5_sharp_drops_15pt']}** capabilities",
        "",
    ]
    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--json", action="store_true", help="Emit structured JSON report")
    ap.add_argument("--out", type=Path, default=None, help="Optional output file path")
    args = ap.parse_args()

    generated_at, records = load_unique_records()
    report = {
        "generated_at": generated_at,
        "history": analyze_history(),
        "corpus": analyze_corpus(records),
    }
    text = json.dumps(report, indent=2) + "\n" if args.json else render_markdown(report)
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    else:
        print(text, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
