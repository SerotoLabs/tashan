#!/usr/bin/env python3
"""Live forensic verifier for tashan's supply-chain findings against live npm & OSV APIs.

Separates still-live malicious / deprecated / postinstall npm packages from stale cached entries
(e.g. packages already replaced by npm `0.0.1-security` holding stubs or unpublished) so no public
report ever cites pre-takedown cached numbers as active risk. Zero external dependencies.

Usage:
  python3 tools/verify_supply_chain_live.py
  python3 tools/verify_supply_chain_live.py --json
"""

from __future__ import annotations

import argparse
import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOOKUP_PATH = ROOT / "web" / "data" / "lookup.json"


def _get_json(url: str, timeout: int = 10) -> dict | None:
    req = urllib.request.Request(url, headers={"user-agent": "tashan-forensic-verifier"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def _post_json(url: str, payload: dict, timeout: int = 10) -> dict | None:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"content-type": "application/json", "user-agent": "tashan-forensic-verifier"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def check_npm_package_live(pkg: str, cached_dl: int = 0) -> dict:
    enc = urllib.parse.quote(pkg, safe="")
    meta = _get_json(f"https://registry.npmjs.org/{enc}")
    dl_obj = _get_json(f"https://api.npmjs.org/downloads/point/last-week/{enc}")
    live_dl = int(dl_obj["downloads"]) if isinstance(dl_obj, dict) and isinstance(dl_obj.get("downloads"), int) else 0

    if not meta:
        return {
            "npm_pkg": pkg,
            "state": "unpublished_or_unreachable",
            "latest": None,
            "cached_dl_wk": cached_dl,
            "live_dl_wk": live_dl,
            "live_osv_ids": [],
            "live_postinstall": None,
        }

    latest = (meta.get("dist-tags") or {}).get("latest")
    desc = str(meta.get("description") or "")
    is_sec_hold = ("security holding" in desc.lower()) or (latest == "0.0.1-security")
    ver_obj = (meta.get("versions") or {}).get(latest or "", {}) if latest else {}
    scripts = ver_obj.get("scripts") or {}
    postinstall = scripts.get("postinstall") or scripts.get("preinstall") or scripts.get("install")

    osv_ids: list[str] = []
    if latest:
        osv = _post_json(
            "https://api.osv.dev/v1/query",
            {"package": {"name": pkg, "ecosystem": "npm"}, "version": latest},
        )
        if osv and isinstance(osv.get("vulns"), list):
            osv_ids = [str(v.get("id")) for v in osv["vulns"] if v.get("id")]

    state = "security_holding" if is_sec_hold else ("live_malicious_or_advisory" if osv_ids else "live_clean_latest")
    return {
        "npm_pkg": pkg,
        "state": state,
        "latest": latest,
        "deprecated": bool(ver_obj.get("deprecated")),
        "cached_dl_wk": cached_dl,
        "live_dl_wk": live_dl,
        "live_osv_ids": osv_ids,
        "live_postinstall": postinstall,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--json", action="store_true", help="Emit JSON output")
    args = ap.parse_args()

    raw = json.loads(LOOKUP_PATH.read_text("utf-8"))
    mal_pkgs: dict[str, int] = {}
    for rec in raw.get("records", []):
        pkg = rec.get("npm_pkg")
        if pkg and str(rec.get("sec_max_severity") or "").upper() == "MALICIOUS":
            mal_pkgs[pkg] = max(mal_pkgs.get(pkg, 0), int(rec.get("npm_downloads") or 0))

    results = [
        check_npm_package_live(pkg, cached_dl)
        for pkg, cached_dl in sorted(mal_pkgs.items(), key=lambda kv: -kv[1])
    ]
    live_active = [r for r in results if r["state"] == "live_malicious_or_advisory"]
    taken_down = [r for r in results if r["state"] in ("security_holding", "unpublished_or_unreachable")]

    report = {
        "verified_at": datetime.now(timezone.utc).isoformat(),
        "lookup_generated_at": raw.get("generated_at"),
        "malicious_checked": len(results),
        "live_active_count": len(live_active),
        "live_active_dl_wk": sum(r["live_dl_wk"] for r in live_active),
        "taken_down_or_holding_count": len(taken_down),
        "rows": results,
    }

    if args.json:
        print(json.dumps(report, indent=2))
        return 0

    print(f"# Live Forensic Verification ({report['verified_at'][:19]}Z)")
    print(f"- Checked {report['malicious_checked']} cached OSV MAL-* npm packages live:")
    print(f"  - Still LIVE with active OSV on latest: {report['live_active_count']} packages ({report['live_active_dl_wk']:,} live weekly downloads)")
    print(f"  - Already taken down / npm 0.0.1-security holding: {report['taken_down_or_holding_count']} packages")
    print()
    for r in results:
        print(
            f"- {r['npm_pkg']}@{r['latest'] or 'gone'} [{r['state']}] "
            f"live_dl={r['live_dl_wk']:,}/wk (cached={r['cached_dl_wk']:,}) "
            f"osv={r['live_osv_ids']} postinstall={r['live_postinstall']!r}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
