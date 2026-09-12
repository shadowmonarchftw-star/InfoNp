#!/usr/bin/env python3
"""Fetch NOC price pages and write data/noc-prices.js.

Deterministic HTML parse — no LLM. Used by the daily GitHub Action.
Stdlib only. SSL verify is attempted first; unverified is a local-mac fallback.
"""
from __future__ import annotations

import json
import re
import ssl
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone, timedelta
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_JS = ROOT / "data" / "noc-prices.js"

UA = "FuelInfoNepal/1.0 (+https://github.com/shadowmonarchftw-star/InfoNp)"
PAGES = {
    "lpg": "https://noc.org.np/lpg",
    "petrol": "https://noc.org.np/petrol",
    "diesel": "https://noc.org.np/diesel",
}

NPT = timezone(timedelta(hours=5, minutes=45))

ZONE_RULES = (
    ("midwest", ("surkhet", "dang")),
    ("hills", ("kathmandu", "pokhara", "dipayal")),
    ("terai-east", ("charali", "biratnagar")),
)


def fetch(url: str) -> str:
    try:
        out = subprocess.check_output(
            [
                "curl", "-fsSL", "--retry", "3", "--retry-delay", "2",
                "--max-time", "45", "-A", UA, url,
            ],
            stderr=subprocess.STDOUT,
        )
        return out.decode("utf-8", "replace")
    except Exception as curl_err:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                return resp.read().decode("utf-8", "replace")
        except Exception:
            ctx = ssl._create_unverified_context()
            try:
                with urllib.request.urlopen(req, timeout=45, context=ctx) as resp:
                    return resp.read().decode("utf-8", "replace")
            except Exception as urllib_err:
                raise SystemExit(f"failed to fetch {url}: curl={curl_err}; urllib={urllib_err}") from urllib_err


def strip_tags(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s)
    s = unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def parse_tables(html: str) -> list[dict]:
    """Pair each h5 heading with the table that follows it."""
    blocks = re.findall(
        r"<h5[^>]*>([\s\S]*?)</h5>([\s\S]*?)(?=<h5|$)",
        html,
        flags=re.I,
    )
    out = []
    for heading_html, rest in blocks:
        heading = strip_tags(heading_html)
        tm = re.search(r"<table[\s\S]*?</table>", rest, flags=re.I)
        if not tm:
            continue
        rows = []
        for tr in re.findall(r"<tr[\s\S]*?</tr>", tm.group(0), flags=re.I):
            cells = [
                strip_tags(c)
                for c in re.findall(r"<t[dh][^>]*>[\s\S]*?</t[dh]>", tr, flags=re.I)
            ]
            cells = [c for c in cells if c]
            if len(cells) < 2:
                continue
            if cells[0].lower().startswith("price"):
                continue
            try:
                price = float(cells[0].replace(",", ""))
            except ValueError:
                continue
            date = cells[1][:10]
            if not re.match(r"\d{4}-\d{2}-\d{2}$", date):
                continue
            if price <= 0:
                continue
            rows.append({"date": date, "npr": price})
        if heading and rows:
            out.append({"heading": heading, "rows": rows})
    return out


def zone_key(heading: str) -> str | None:
    h = heading.lower().replace(" ", "")
    for key, needles in ZONE_RULES:
        if all(n in h for n in needles):
            return key
    return None


def newest_series(blocks: list[dict], zone: str) -> list[dict]:
    """Pick the 2026-bearing table for a zone (current grouping, not 2023 leftovers)."""
    candidates = []
    for b in blocks:
        if zone_key(b["heading"]) != zone:
            continue
        if any(r["date"].startswith("2026") or r["date"].startswith("2025") for r in b["rows"]):
            candidates.append(b["rows"])
    if not candidates:
        return []
    # Prefer the series whose newest date is latest; then longest.
    candidates.sort(key=lambda rows: (rows[0]["date"], len(rows)), reverse=True)
    return candidates[0]


def round_npr(n: float) -> float | int:
    if abs(n - round(n)) < 1e-9:
        return int(round(n))
    return round(n, 1)


def lpg_history(rows: list[dict]) -> list[dict]:
    """Oldest-first, with half-cylinder flag when NOC listed the 7.1 kg price."""
    recs = []
    for r in sorted(rows, key=lambda x: x["date"]):
        npr = round_npr(r["npr"])
        half = npr <= 1200
        rec = {"date": r["date"], "npr": npr, "equivNpr": npr * 2 if half else npr}
        if half:
            rec["halfCylinder"] = True
        recs.append(rec)
    return recs


def fuel_payload(blocks: list[dict], source_id: str) -> dict:
    history = {}
    current = []
    as_of = None
    for zone in ("terai-east", "midwest", "hills"):
        rows = newest_series(blocks, zone)
        if not rows:
            continue
        # NOC tables are newest-first; keep that for petrol/diesel.
        hist = [{"date": r["date"], "npr": round_npr(r["npr"])} for r in rows]
        history[zone] = hist
        current.append({"zone": zone, "nprPerLitre": hist[0]["npr"]})
        if as_of is None or hist[0]["date"] > as_of:
            as_of = hist[0]["date"]
    if not current:
        raise SystemExit("no current petrol/diesel zones parsed")
    return {"current": current, "asOf": as_of, "history": history, "sourceId": source_id}


def dump_js(obj: dict) -> str:
    payload = json.dumps(obj, ensure_ascii=False, indent=2)
    return (
        "/* Generated by scripts/update_noc_prices.py — do not edit by hand. */\n"
        "const NOC = "
        + payload
        + ";\n"
    )


def main() -> int:
    now = datetime.now(NPT)
    html_dir = None
    if len(sys.argv) > 1 and sys.argv[1] == "--html-dir":
        html_dir = Path(sys.argv[2])

    pages = {}
    for fuel, url in PAGES.items():
        if html_dir:
            pages[fuel] = (html_dir / f"noc-{fuel}.html").read_text(encoding="utf-8", errors="replace")
        else:
            pages[fuel] = fetch(url)

    lpg_blocks = parse_tables(pages["lpg"])
    # LPG is nationwide-uniform; any current 2026 zone series is fine.
    lpg_rows = newest_series(lpg_blocks, "hills") or newest_series(lpg_blocks, "terai-east")
    if not lpg_rows:
        raise SystemExit("failed to parse LPG 2026 price table")
    lpg_hist = lpg_history(lpg_rows)
    latest_lpg = lpg_hist[-1]

    noc = {
        "lastChecked": now.strftime("%Y-%m-%d"),
        "lastCheckedAt": now.isoformat(timespec="minutes"),
        "lpg": {
            "npr": latest_lpg["npr"],
            "kg": 7.1 if latest_lpg.get("halfCylinder") else 14.2,
            "asOf": latest_lpg["date"],
            "history": lpg_hist,
            "sourceId": "noc-lpg",
        },
        "petrol": fuel_payload(parse_tables(pages["petrol"]), "noc-petrol"),
        "diesel": fuel_payload(parse_tables(pages["diesel"]), "noc-diesel"),
    }

    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    OUT_JS.write_text(dump_js(noc), encoding="utf-8")
    print(
        f"wrote {OUT_JS.relative_to(ROOT)}  "
        f"LPG {noc['lpg']['npr']} as of {noc['lpg']['asOf']}  "
        f"petrol hills {next(z['nprPerLitre'] for z in noc['petrol']['current'] if z['zone']=='hills')}  "
        f"checked {noc['lastChecked']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
