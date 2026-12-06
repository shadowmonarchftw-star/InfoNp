#!/usr/bin/env python3
"""Fetch Nepal fuel prices and write data/noc-prices.js.

Deterministic parse — no LLM. Used by the daily GitHub Action. Stdlib only.

Order:
  1. Nepal Oil Corporation HTML (noc.org.np lpg / petrol / diesel). This is
     the official series and includes zone history.
  2. Hamro Patro's public depot-zone table
     (https://www.hamropatro.com/en/fuel), when that host answers. GitHub
     runners are often blocked here too.
  3. GlobalPetrolPrices Nepal
     (https://www.globalpetrolprices.com/Nepal/). This host answers from
     GitHub-hosted runners. It publishes one headline pump rate per product,
     which this script applies only to the Kathmandu / Pokhara / Dipayal
     zone. The other two zones and LPG are left at their last good values.
     The gap between zones is not calculated.

Kerosene is on the GlobalPetrolPrices page and ATF is on NOC's retail
bulletin, but this file's schema is only LPG, petrol, and diesel. Those
two products are not added here.

If every source fails, the existing file is left untouched and the process
exits 1 so the workflow stays red. A partial or empty document is never
written.
"""
from __future__ import annotations

import json
import re
import ssl
import subprocess
import sys
import urllib.error
import urllib.request
from copy import deepcopy
from datetime import datetime, timezone, timedelta, date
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
HAMRO_URL = "https://www.hamropatro.com/en/fuel"
GPP_URL = "https://www.globalpetrolprices.com/Nepal/"

NPT = timezone(timedelta(hours=5, minutes=45))
ZONES = ("terai-east", "midwest", "hills")
# Hamro's own date can be old while the rates are still current, because
# NOC often holds prices for weeks. A quote newer than this is "recent"
# on its own. Older Hamro quotes need the GlobalPetrolPrices cross-check.
HAMRO_FRESH_DAYS = 21
GPP_FRESH_DAYS = 14

ZONE_RULES = (
    ("midwest", ("surkhet", "dang")),
    ("hills", ("kathmandu", "pokhara", "dipayal")),
    ("terai-east", ("charali", "biratnagar")),
)

NEPALI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


class PriceError(Exception):
    """A source could not be fetched or did not yield a usable quote."""


def gh_annotation(level: str, message: str) -> None:
    """Emit a GitHub Actions annotation plus a plain log line."""
    flat = message.replace("\r", " ").replace("\n", " ")
    flat = flat.replace("%", "%25").replace("::", " ")
    print(f"::{level}::{flat}")
    print(f"{level}: {message}")


def fetch(url: str, timeout: int = 45) -> str:
    """GET a public page. Raises PriceError. Does not bypass Cloudflare."""
    curl_err: Exception | None = None
    try:
        out = subprocess.check_output(
            [
                "curl", "-fsSL", "--retry", "2", "--retry-delay", "1",
                "--max-time", str(timeout), "-A", UA, url,
            ],
            stderr=subprocess.STDOUT,
        )
        text = out.decode("utf-8", "replace")
    except Exception as exc:
        curl_err = exc
        text = ""
    if not text:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        urllib_err: Exception | None = None
        for ctx in (ssl.create_default_context(), ssl._create_unverified_context()):
            try:
                with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
                    text = resp.read().decode("utf-8", "replace")
                    break
            except Exception as exc:
                urllib_err = exc
        if not text:
            code = ""
            if isinstance(urllib_err, urllib.error.HTTPError):
                code = f" HTTP {urllib_err.code}"
            raise PriceError(
                f"failed to fetch {url}:{code} curl={curl_err}; urllib={urllib_err}"
            ) from urllib_err
    if _looks_blocked(text):
        raise PriceError(f"{url} returned a bot challenge instead of a price page")
    return text


def _looks_blocked(html: str) -> bool:
    head = html[:4000].lower()
    return "just a moment" in head and ("cloudflare" in head or "cdn-cgi" in head)


def strip_tags(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s)
    s = unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def parse_num(raw: str) -> float:
    s = strip_tags(raw).translate(NEPALI_DIGITS)
    s = s.replace(",", "").replace(" ", "")
    s = re.sub(r"[^0-9.\-]", "", s)
    return float(s)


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
            date_s = cells[1][:10]
            if not re.match(r"\d{4}-\d{2}-\d{2}$", date_s):
                continue
            if price <= 0:
                continue
            rows.append({"date": date_s, "npr": price})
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


def same_price(a, b) -> bool:
    return abs(float(a) - float(b)) < 0.001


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
    for zone in ZONES:
        rows = newest_series(blocks, zone)
        if not rows:
            continue
        # NOC tables are newest-first; keep that for petrol/diesel.
        hist = [{"date": r["date"], "npr": round_npr(r["npr"])} for r in rows]
        history[zone] = hist
        current.append({"zone": zone, "nprPerLitre": hist[0]["npr"]})
        if as_of is None or hist[0]["date"] > as_of:
            as_of = hist[0]["date"]
    if len(current) != 3:
        raise PriceError("no current petrol/diesel zones parsed")
    return {"current": current, "asOf": as_of, "history": history, "sourceId": source_id}


def dump_js(obj: dict, via: str) -> str:
    payload = json.dumps(obj, ensure_ascii=False, indent=2)
    note = re.sub(r"\s+", " ", via).strip()
    return (
        "/* Generated by scripts/update_noc_prices.py — do not edit by hand. */\n"
        f"/* {note} */\n"
        "const NOC = "
        + payload
        + ";\n"
    )


def prices_sane(obj: dict) -> bool:
    """Reject empty or nonsense documents before they can replace the file."""
    try:
        lpg = obj["lpg"]
        npr = float(lpg["npr"])
        if not 400 <= npr <= 6000:
            return False
        if not re.match(r"\d{4}-\d{2}-\d{2}$", lpg["asOf"]):
            return False
        if not lpg["history"] or not same_price(lpg["history"][-1]["npr"], npr):
            return False
        for fuel in ("petrol", "diesel"):
            block = obj[fuel]
            zones = [c["zone"] for c in block["current"]]
            if zones != list(ZONES):
                return False
            if not re.match(r"\d{4}-\d{2}-\d{2}$", block["asOf"]):
                return False
            for c in block["current"]:
                price = float(c["nprPerLitre"])
                if not 40 <= price <= 800:
                    return False
                hist = block["history"][c["zone"]]
                if not hist or not same_price(hist[0]["npr"], price):
                    return False
        return True
    except (KeyError, TypeError, ValueError):
        return False


def load_existing() -> dict | None:
    if not OUT_JS.exists():
        return None
    text = OUT_JS.read_text(encoding="utf-8")
    m = re.search(r"const NOC = (\{.*\})\s*;\s*$", text, re.S)
    if not m:
        return None
    try:
        data = json.loads(m.group(1))
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict) or not prices_sane(data):
        return None
    return data


def write_noc(obj: dict, via: str) -> None:
    if not prices_sane(obj):
        raise PriceError("refusing to write a price file that failed sanity checks")
    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT_JS.with_suffix(".js.tmp")
    tmp.write_text(dump_js(obj, via), encoding="utf-8")
    tmp.replace(OUT_JS)


def build_from_noc(html_dir: Path | None) -> dict:
    pages = {}
    for fuel, url in PAGES.items():
        if html_dir:
            pages[fuel] = (html_dir / f"noc-{fuel}.html").read_text(encoding="utf-8", errors="replace")
        else:
            pages[fuel] = fetch(url)
        if _looks_blocked(pages[fuel]):
            raise PriceError(f"NOC {fuel} page was a bot challenge")

    lpg_blocks = parse_tables(pages["lpg"])
    # LPG is nationwide-uniform; any current zone series is fine.
    lpg_rows = newest_series(lpg_blocks, "hills") or newest_series(lpg_blocks, "terai-east")
    if not lpg_rows:
        raise PriceError("failed to parse LPG price table")
    lpg_hist = lpg_history(lpg_rows)
    latest_lpg = lpg_hist[-1]
    now = datetime.now(NPT)
    return {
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


def _json_blobs(html: str) -> list[dict]:
    blobs = []
    for raw in re.findall(
        r'<script[^>]*type="application/json"[^>]*>(.*?)</script>',
        html,
        flags=re.S | re.I,
    ):
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict):
            blobs.append(data)
    return blobs


def parse_hamro(html: str) -> dict:
    """Depot-zone petrol, diesel, and LPG from Hamro Patro's fuel page."""
    segment = None
    fresh = False
    for blob in _json_blobs(html):
        data = blob.get("data") if isinstance(blob.get("data"), dict) else None
        if data and isinstance(data.get("segment"), dict):
            segment = data["segment"]
            fresh = bool(data.get("fresh"))
            break
    zones: dict[str, dict[str, float | int]] = {}
    quote_date = None
    if segment:
        quote_date = segment.get("date") or None
        if quote_date and not re.match(r"\d{4}-\d{2}-\d{2}$", str(quote_date)):
            quote_date = None
        for item in segment.get("items") or []:
            zone = zone_key(str(item.get("name") or ""))
            if not zone:
                continue
            got: dict[str, float | int] = {}
            for entry in item.get("prices") or []:
                name = str(entry.get("name") or "").strip().lower()
                if name not in ("petrol", "diesel", "lpg"):
                    continue
                price = entry.get("price") or {}
                got[name] = round_npr(float(price.get("price")))
            if "petrol" in got and "diesel" in got:
                zones[zone] = got
    if len(zones) != 3:
        zones = _parse_hamro_html(html)
    if set(zones) != set(ZONES):
        raise PriceError(
            f"Hamro Patro did not include all three depot zones (got {sorted(zones)})"
        )
    lpg_values = {z["lpg"] for z in zones.values() if "lpg" in z}
    if len(lpg_values) != 1:
        raise PriceError("Hamro Patro LPG price missing or not uniform across zones")
    return {
        "date": quote_date,
        "fresh": fresh,
        "lpg": next(iter(lpg_values)),
        "petrol": {z: zones[z]["petrol"] for z in ZONES},
        "diesel": {z: zones[z]["diesel"] for z in ZONES},
    }


def _parse_hamro_html(html: str) -> dict[str, dict[str, float | int]]:
    """Fallback if the embedded JSON is absent: h2 heading plus dt/span pairs."""
    zones: dict[str, dict[str, float | int]] = {}
    for heading_html, rest in re.findall(
        r"<h2[^>]*>([\s\S]*?)</h2>([\s\S]*?)</li>",
        html,
        flags=re.I,
    ):
        zone = zone_key(strip_tags(heading_html))
        if not zone:
            continue
        got: dict[str, float | int] = {}
        for label_html, value_html in re.findall(
            r"<dt[^>]*>([\s\S]*?)</dt>[\s\S]*?<span[^>]*>([\s\S]*?)</span>",
            rest,
            flags=re.I,
        ):
            label = strip_tags(label_html).lower()
            key = {"petrol": "petrol", "diesel": "diesel", "lpg": "lpg"}.get(label)
            if not key:
                continue
            got[key] = round_npr(parse_num(value_html))
        if "petrol" in got and "diesel" in got and "lpg" in got:
            zones[zone] = got
    return zones


def parse_gpp(html: str) -> dict:
    """National pump prices from GlobalPetrolPrices' Nepal overview table.

    The table is one rate per product (the Kathmandu / headline pump price),
    not the three NOC depot zones. Gasoline and diesel corroborate Hamro's
    hills zone. Kerosene is parsed for the log only.
    """
    found = {}
    for fuel, day, month, year, npr in re.findall(
        r"href='/Nepal/(gasoline|diesel|kerosene)_prices/'[\s\S]{0,500}?"
        r"(\d{2})\.(\d{2})\.(\d{4})\s*</td>\s*<td class=\"value\">\s*"
        r"([0-9]+(?:\.[0-9]+)?)",
        html,
        flags=re.I,
    ):
        iso = f"{year}-{month}-{day}"
        found[fuel.lower()] = {"date": iso, "npr": round_npr(float(npr))}
    if "gasoline" not in found or "diesel" not in found:
        raise PriceError("GlobalPetrolPrices Nepal page had no gasoline/diesel table")
    for fuel in ("gasoline", "diesel"):
        price = float(found[fuel]["npr"])
        if not 40 <= price <= 800:
            raise PriceError(f"GlobalPetrolPrices {fuel} price {price} is outside 40–800")
    return found


def _age_days(iso: str | None, today: date) -> int | None:
    if not iso:
        return None
    try:
        observed = datetime.strptime(iso, "%Y-%m-%d").date()
    except ValueError:
        return None
    return (today - observed).days


def _recent(iso: str | None, today: date, limit: int) -> bool:
    age = _age_days(iso, today)
    return age is not None and -1 <= age <= limit


def _gpp_status(hamro: dict, gpp: dict | None, today: date) -> tuple[bool, bool]:
    """Return (gpp_is_recent, kathmandu_petrol_and_diesel_match)."""
    if not gpp or "gasoline" not in gpp or "diesel" not in gpp:
        return False, False
    recent = _recent(gpp["gasoline"]["date"], today, GPP_FRESH_DAYS) and _recent(
        gpp["diesel"]["date"], today, GPP_FRESH_DAYS
    )
    match = same_price(hamro["petrol"]["hills"], gpp["gasoline"]["npr"]) and same_price(
        hamro["diesel"]["hills"], gpp["diesel"]["npr"]
    )
    return recent, match


def select_fallback(hamro: dict, gpp: dict | None, today: date) -> str:
    """Return a short reason string, or raise PriceError.

    A recent Hamro Patro table already has all three depot zones, so it is
    used even when the weekly GlobalPetrolPrices series has not caught up.
    An old Hamro table is used only when that series still shows the same
    Kathmandu petrol and diesel rates — otherwise the zone gaps would be a guess.
    """
    hamro_recent = bool(hamro.get("fresh")) or _recent(hamro.get("date"), today, HAMRO_FRESH_DAYS)
    gpp_recent, gpp_match = _gpp_status(hamro, gpp, today)
    if hamro_recent and gpp_match:
        return "Hamro Patro depot-zone table, matching GlobalPetrolPrices Nepal petrol and diesel"
    if hamro_recent and gpp_recent and not gpp_match:
        return (
            "Hamro Patro depot-zone table (recent). GlobalPetrolPrices Kathmandu "
            f"petrol/diesel are {gpp['gasoline']['npr']}/{gpp['diesel']['npr']}, "
            "which differs; the zone table was kept"
        )
    if hamro_recent:
        return "Hamro Patro depot-zone table (recent on its own)"
    if gpp_recent and gpp_match:
        return (
            "Hamro Patro depot-zone table (its own date is old) corroborated by "
            f"GlobalPetrolPrices Nepal petrol/diesel updated {gpp['gasoline']['date']}"
        )
    hamro_bit = f"Hamro date {hamro.get('date') or 'unknown'}, fresh={hamro.get('fresh')}"
    if gpp_recent and not gpp_match:
        raise PriceError(
            f"{hamro_bit}; GlobalPetrolPrices {gpp['gasoline']['date']} "
            f"is {gpp['gasoline']['npr']}/{gpp['diesel']['npr']} and does not match "
            "Hamro's Kathmandu rates, so zone prices were not guessed"
        )
    raise PriceError(f"{hamro_bit}; GlobalPetrolPrices was missing or older than {GPP_FRESH_DAYS} days")


def _lpg_record(npr: float | int, on: str) -> dict:
    npr = round_npr(float(npr))
    half = npr <= 1200
    rec = {"date": on, "npr": npr, "equivNpr": npr * 2 if half else npr}
    if half:
        rec["halfCylinder"] = True
    return rec


def _apply_litre(block: dict, prices: dict, observed: str) -> None:
    current = {c["zone"]: c for c in block["current"]}
    changed = any(not same_price(current[z]["nprPerLitre"], prices[z]) for z in ZONES)
    if not changed:
        return
    if block.get("asOf") and observed < block["asOf"]:
        raise PriceError(
            f"refusing to roll {block.get('sourceId', 'fuel')} back from {block['asOf']} to {observed}"
        )
    for zone in ZONES:
        price = round_npr(float(prices[zone]))
        current[zone]["nprPerLitre"] = price
        hist = block["history"].setdefault(zone, [])
        if hist and hist[0]["date"] == observed:
            hist[0]["npr"] = price
        elif not hist or observed > hist[0]["date"]:
            hist.insert(0, {"date": observed, "npr": price})
        else:
            raise PriceError(f"cannot insert {zone} price on {observed} ahead of {hist[0]['date']}")
    block["asOf"] = max(block["asOf"], observed) if block.get("asOf") else observed


def _apply_lpg(block: dict, npr: float | int, observed: str) -> None:
    npr = round_npr(float(npr))
    if same_price(block["npr"], npr):
        return
    if block.get("asOf") and observed < block["asOf"]:
        raise PriceError(f"refusing to roll LPG back from {block['asOf']} to {observed}")
    hist = block["history"]
    if hist and hist[-1]["date"] == observed:
        hist[-1] = _lpg_record(npr, observed)
    elif not hist or observed > hist[-1]["date"]:
        hist.append(_lpg_record(npr, observed))
    else:
        raise PriceError(f"cannot insert LPG price on {observed} ahead of {hist[-1]['date']}")
    block["npr"] = npr
    block["kg"] = 7.1 if npr <= 1200 else 14.2
    block["asOf"] = observed


def _blank_from_quote(quote: dict, observed: str, now: datetime) -> dict:
    def litre(prices: dict, source_id: str) -> dict:
        return {
            "current": [{"zone": z, "nprPerLitre": prices[z]} for z in ZONES],
            "asOf": observed,
            "history": {z: [{"date": observed, "npr": prices[z]}] for z in ZONES},
            "sourceId": source_id,
        }

    lpg_npr = quote["lpg"]
    return {
        "lastChecked": now.strftime("%Y-%m-%d"),
        "lastCheckedAt": now.isoformat(timespec="minutes"),
        "lpg": {
            "npr": lpg_npr,
            "kg": 7.1 if lpg_npr <= 1200 else 14.2,
            "asOf": observed,
            "history": [_lpg_record(lpg_npr, observed)],
            "sourceId": "noc-lpg",
        },
        "petrol": litre(quote["petrol"], "noc-petrol"),
        "diesel": litre(quote["diesel"], "noc-diesel"),
    }


def merge_quote(existing: dict | None, quote: dict, observed: str, now: datetime) -> dict:
    """Keep history. Only append a point when a price actually changed."""
    if existing is None:
        return _blank_from_quote(quote, observed, now)
    out = deepcopy(existing)
    out["lastChecked"] = now.strftime("%Y-%m-%d")
    out["lastCheckedAt"] = now.isoformat(timespec="minutes")
    _apply_litre(out["petrol"], quote["petrol"], observed)
    _apply_litre(out["diesel"], quote["diesel"], observed)
    _apply_lpg(out["lpg"], quote["lpg"], observed)
    # sourceId stays noc-lpg / noc-petrol / noc-diesel: the rates are still
    # NOC's, and the UI cites those ids. The file header records the fetch path.
    return out


def observation_date(hamro: dict, gpp: dict | None) -> str:
    dates = [hamro.get("date")]
    if gpp:
        dates.append(gpp.get("gasoline", {}).get("date"))
        dates.append(gpp.get("diesel", {}).get("date"))
    dates = [d for d in dates if isinstance(d, str) and re.match(r"\d{4}-\d{2}-\d{2}$", d)]
    if not dates:
        raise PriceError("fallback quote had no observation date")
    return max(dates)


def _apply_hills(block: dict, price: float | int, observed: str) -> None:
    """Update only the Kathmandu / Pokhara / Dipayal series."""
    price = round_npr(float(price))
    current = next(c for c in block["current"] if c["zone"] == "hills")
    hist = block["history"]["hills"]
    if same_price(current["nprPerLitre"], price):
        return
    if hist and observed < hist[0]["date"]:
        raise PriceError(
            f"refusing to roll hills {block.get('sourceId', 'fuel')} back "
            f"from {hist[0]['date']} to {observed}"
        )
    current["nprPerLitre"] = price
    if hist and hist[0]["date"] == observed:
        hist[0]["npr"] = price
    elif not hist or observed > hist[0]["date"]:
        hist.insert(0, {"date": observed, "npr": price})
    else:
        raise PriceError(f"cannot insert hills price on {observed} ahead of {hist[0]['date']}")
    if not block.get("asOf") or observed > block["asOf"]:
        block["asOf"] = observed


def merge_gpp_hills(existing: dict | None, gpp: dict, now: datetime) -> dict:
    """Apply GlobalPetrolPrices' single petrol and diesel rates to hills only.

    Terai and midwest prices, and LPG, stay exactly as in the previous file.
    Their gaps are not derived from the headline rate.
    """
    if existing is None or not prices_sane(existing):
        raise PriceError(
            "GlobalPetrolPrices publishes one Nepal rate per product, not depot zones, "
            "and there is no previous zone file to keep"
        )
    for fuel, key in (("gasoline", "petrol"), ("diesel", "diesel")):
        if not _recent(gpp[fuel]["date"], now.date(), GPP_FRESH_DAYS):
            raise PriceError(
                f"GlobalPetrolPrices {fuel} date {gpp[fuel]['date']} is older than {GPP_FRESH_DAYS} days"
            )
    out = deepcopy(existing)
    out["lastChecked"] = now.strftime("%Y-%m-%d")
    out["lastCheckedAt"] = now.isoformat(timespec="minutes")
    _apply_hills(out["petrol"], gpp["gasoline"]["npr"], gpp["gasoline"]["date"])
    _apply_hills(out["diesel"], gpp["diesel"]["npr"], gpp["diesel"]["date"])
    return out


def build_fallback(today: date) -> tuple[dict, str | None, str, bool]:
    """Return (quote, observation date, reason, hills_only).

    hills_only is true when the quote is a GlobalPetrolPrices table and
    observation date is unused (each product carries its own date).
    """
    errors: list[str] = []
    hamro = None
    try:
        hamro = parse_hamro(fetch(HAMRO_URL, timeout=30))
    except PriceError as exc:
        errors.append(str(exc))
        print(f"Hamro Patro unavailable: {exc}")

    gpp = None
    try:
        gpp = parse_gpp(fetch(GPP_URL, timeout=30))
    except PriceError as exc:
        errors.append(str(exc))
        print(f"GlobalPetrolPrices unavailable: {exc}")

    if gpp and "kerosene" in gpp:
        print(
            f"note: GlobalPetrolPrices kerosene {gpp['kerosene']['npr']} NPR/L "
            f"on {gpp['kerosene']['date']} (not stored; schema is LPG, petrol, diesel)"
        )

    if hamro is not None:
        try:
            reason = select_fallback(hamro, gpp, today)
            return hamro, observation_date(hamro, gpp), reason, False
        except PriceError as exc:
            errors.append(str(exc))
            print(f"Hamro Patro quote not used: {exc}")

    if gpp is not None:
        gas_recent = _recent(gpp["gasoline"]["date"], today, GPP_FRESH_DAYS)
        diesel_recent = _recent(gpp["diesel"]["date"], today, GPP_FRESH_DAYS)
        if gas_recent and diesel_recent:
            reason = (
                "GlobalPetrolPrices Nepal headline petrol and diesel "
                f"updated {gpp['gasoline']['date']}, applied only to the "
                "Kathmandu/Pokhara/Dipayal zone. Other zones and LPG were not changed"
            )
            return gpp, None, reason, True
        errors.append(
            "GlobalPetrolPrices dates were missing or older than "
            f"{GPP_FRESH_DAYS} days "
            f"(gasoline {gpp['gasoline']['date']}, diesel {gpp['diesel']['date']})"
        )
    raise PriceError(" | ".join(errors) or "no reachable fuel-price source")


def summarize(noc: dict, via: str) -> str:
    hills_petrol = next(z["nprPerLitre"] for z in noc["petrol"]["current"] if z["zone"] == "hills")
    return (
        f"wrote {OUT_JS.relative_to(ROOT)}  "
        f"LPG {noc['lpg']['npr']} as of {noc['lpg']['asOf']}  "
        f"petrol hills {hills_petrol}  "
        f"checked {noc['lastChecked']}  "
        f"via {via}"
    )


def preserve_and_fail(reasons: list[str]) -> int:
    detail = " | ".join(reasons)
    gh_annotation(
        "error",
        "Fuel price update failed and data/noc-prices.js was left unchanged. " + detail,
    )
    return 1


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "--self-test":
        return self_test()

    now = datetime.now(NPT)
    html_dir = None
    if len(sys.argv) > 1 and sys.argv[1] == "--html-dir":
        if len(sys.argv) < 3:
            print("usage: update_noc_prices.py --html-dir DIR", file=sys.stderr)
            return 2
        html_dir = Path(sys.argv[2])

    if html_dir:
        try:
            noc = build_from_noc(html_dir)
        except (OSError, PriceError) as exc:
            return preserve_and_fail([str(exc)])
        if not prices_sane(noc):
            return preserve_and_fail(["NOC HTML did not produce a sane price file"])
        via = "Source: local NOC HTML fixtures."
        write_noc(noc, via)
        print(summarize(noc, via))
        return 0

    reasons: list[str] = []
    try:
        noc = build_from_noc(None)
    except PriceError as exc:
        reasons.append(str(exc))
        print(f"NOC unavailable: {exc}")
        noc = None
    if noc is not None and prices_sane(noc):
        via = "Source: noc.org.np LPG, petrol, and diesel pages."
        write_noc(noc, via)
        print(summarize(noc, via))
        return 0
    if noc is not None:
        reasons.append("NOC parse failed sanity checks")

    try:
        quote, observed, reason, hills_only = build_fallback(now.date())
        if hills_only:
            merged = merge_gpp_hills(load_existing(), quote, now)
        else:
            merged = merge_quote(load_existing(), quote, observed or "", now)
    except PriceError as exc:
        reasons.append(str(exc))
        return preserve_and_fail(reasons)
    if not prices_sane(merged):
        reasons.append("fallback merge failed sanity checks")
        return preserve_and_fail(reasons)

    via = f"Source: {reason}. Official pages: https://noc.org.np/lpg https://noc.org.np/petrol https://noc.org.np/diesel"
    write_noc(merged, via)
    gh_annotation(
        "warning",
        "noc.org.np was blocked or unreadable. Used " + reason + ". Last good history was kept.",
    )
    print(summarize(merged, reason))
    return 0


def self_test() -> int:
    failures = []

    def check(name: str, cond: bool) -> None:
        if not cond:
            failures.append(name)
            print(f"FAIL {name}")
        else:
            print(f"ok   {name}")

    noc_html = """
    <h5>Charali, Biratnagar, Mahendranagar, Birgunj, Amlekhjung, Bhalbari, Nepalgung, Dhangadi</h5>
    <table><tr><td>Price</td><td>Date</td></tr>
    <tr><td>197.5</td><td>2026-09-02</td></tr></table>
    <h5>Surkhet, Dang</h5>
    <table><tr><td>199</td><td>2026-09-02</td></tr></table>
    <h5>Kathmandu, Pokhara, Dipayal</h5>
    <table><tr><td>200</td><td>2026-09-02</td></tr></table>
    """
    blocks = parse_tables(noc_html)
    payload = fuel_payload(blocks, "noc-petrol")
    check("noc zones", [c["zone"] for c in payload["current"]] == list(ZONES))
    check("noc hills", payload["current"][2]["nprPerLitre"] == 200)

    hamro_html = """
    <script type="application/json">
    {"page":"fuel","data":{"fresh":false,"segment":{"date":"2026-08-17","items":[
      {"name":"Charali, Biratnagar, Mahendranagar(Dhanusa), Birgunj, Amlekhjung, Bhalbari, Nepalgung, Dhangadi",
       "prices":[{"name":"Petrol","price":{"price":197.5}},{"name":"Diesel","price":{"price":197.5}},{"name":"Lpg","price":{"price":2060}}]},
      {"name":"Surkhet, Dang",
       "prices":[{"name":"Petrol","price":{"price":199}},{"name":"Diesel","price":{"price":199}},{"name":"Lpg","price":{"price":2060}}]},
      {"name":"Kathmandu, Pokhara, Dipayal",
       "prices":[{"name":"Petrol","price":{"price":200}},{"name":"Diesel","price":{"price":200}},{"name":"Lpg","price":{"price":2060}}]}
    ]}}}
    </script>
    """
    hamro = parse_hamro(hamro_html)
    check("hamro hills", hamro["petrol"]["hills"] == 200 and hamro["lpg"] == 2060)
    check("hamro not fresh", hamro["fresh"] is False)

    gpp_html = """
    <table><tbody>
    <tr><th><a href='/Nepal/gasoline_prices/'>Gasoline prices</a></th>
      <td class="value">30.11.2026</td><td class="value">200</td><td class="value">1.353</td></tr>
    <tr><th><a href='/Nepal/diesel_prices/'>Diesel prices</a></th>
      <td class="value">30.11.2026</td><td class="value">200</td><td class="value">1.353</td></tr>
    <tr><th><a href='/Nepal/kerosene_prices/'>Kerosene prices</a></th>
      <td class="value">30.11.2026</td><td class="value">200</td><td class="value">1.353</td></tr>
    </tbody></table>
    """
    gpp = parse_gpp(gpp_html)
    check("gpp date", gpp["gasoline"]["date"] == "2026-11-30" and gpp["gasoline"]["npr"] == 200)
    today = date(2026, 12, 2)
    reason = select_fallback(hamro, gpp, today)
    check("stale hamro corroborated", "corroborated" in reason)

    existing = {
        "lastChecked": "2026-09-12",
        "lastCheckedAt": "2026-09-12T20:07+05:45",
        "lpg": {
            "npr": 2060, "kg": 14.2, "asOf": "2026-09-02",
            "history": [{"date": "2026-09-02", "npr": 2060, "equivNpr": 2060}],
            "sourceId": "noc-lpg",
        },
        "petrol": {
            "current": [
                {"zone": "terai-east", "nprPerLitre": 197.5},
                {"zone": "midwest", "nprPerLitre": 199},
                {"zone": "hills", "nprPerLitre": 200},
            ],
            "asOf": "2026-09-02",
            "history": {
                "terai-east": [{"date": "2026-09-02", "npr": 197.5}],
                "midwest": [{"date": "2026-09-02", "npr": 199}],
                "hills": [{"date": "2026-09-02", "npr": 200}],
            },
            "sourceId": "noc-petrol",
        },
        "diesel": {
            "current": [
                {"zone": "terai-east", "nprPerLitre": 197.5},
                {"zone": "midwest", "nprPerLitre": 199},
                {"zone": "hills", "nprPerLitre": 200},
            ],
            "asOf": "2026-09-02",
            "history": {
                "terai-east": [{"date": "2026-09-02", "npr": 197.5}],
                "midwest": [{"date": "2026-09-02", "npr": 199}],
                "hills": [{"date": "2026-09-02", "npr": 200}],
            },
            "sourceId": "noc-diesel",
        },
    }
    now = datetime(2026, 12, 2, 10, 15, tzinfo=NPT)
    merged = merge_quote(existing, hamro, "2026-11-30", now)
    check("unchanged history kept", merged["petrol"]["history"]["hills"] == existing["petrol"]["history"]["hills"])
    check("asOf stays", merged["petrol"]["asOf"] == "2026-09-02")
    check("lastChecked moves", merged["lastChecked"] == "2026-12-02")
    check("sane", prices_sane(merged))

    changed = deepcopy(hamro)
    changed["petrol"] = dict(changed["petrol"])
    changed["petrol"]["hills"] = 210
    changed["petrol"]["midwest"] = 209
    changed["petrol"]["terai-east"] = 207.5
    bumped = merge_quote(existing, changed, "2026-11-30", now)
    check("history prepended", bumped["petrol"]["history"]["hills"][0] == {"date": "2026-11-30", "npr": 210})
    check("older point kept", bumped["petrol"]["history"]["hills"][1]["npr"] == 200)

    try:
        merge_quote(existing, changed, "2026-08-01", now)
        check("rollback rejected", False)
    except PriceError:
        check("rollback rejected", True)

    mismatch = deepcopy(gpp)
    mismatch["gasoline"] = {"date": "2026-11-30", "npr": 210}
    try:
        select_fallback(hamro, mismatch, today)
        check("stale disagreement rejected", False)
    except PriceError:
        check("stale disagreement rejected", True)

    fresh = deepcopy(hamro)
    fresh["fresh"] = True
    fresh["date"] = "2026-12-01"
    fresh_reason = select_fallback(fresh, mismatch, today)
    check("recent hamro kept when cross-check lags", "differs" in fresh_reason)

    gpp_only = merge_gpp_hills(existing, gpp, now)
    check("gpp match keeps zones", gpp_only["petrol"]["current"] == existing["petrol"]["current"])
    check("gpp match keeps diesel zones", gpp_only["diesel"]["current"] == existing["diesel"]["current"])
    check("gpp match keeps lpg", gpp_only["lpg"] == existing["lpg"])
    check("gpp match moves check", gpp_only["lastChecked"] == "2026-12-02")
    check("gpp match sane", prices_sane(gpp_only))

    gpp_up = deepcopy(gpp)
    gpp_up["gasoline"] = {"date": "2026-11-30", "npr": 210}
    gpp_up["diesel"] = {"date": "2026-11-30", "npr": 205}
    partial = merge_gpp_hills(existing, gpp_up, now)
    hills_petrol = next(c["nprPerLitre"] for c in partial["petrol"]["current"] if c["zone"] == "hills")
    terai_petrol = next(c["nprPerLitre"] for c in partial["petrol"]["current"] if c["zone"] == "terai-east")
    hills_diesel = next(c["nprPerLitre"] for c in partial["diesel"]["current"] if c["zone"] == "hills")
    midwest_diesel = next(c["nprPerLitre"] for c in partial["diesel"]["current"] if c["zone"] == "midwest")
    check("gpp hills petrol updated", hills_petrol == 210)
    check("gpp terai petrol not invented", terai_petrol == 197.5)
    check("gpp terai history not stamped", partial["petrol"]["history"]["terai-east"] == existing["petrol"]["history"]["terai-east"])
    check("gpp hills history", partial["petrol"]["history"]["hills"][0] == {"date": "2026-11-30", "npr": 210})
    check("gpp diesel hills updated", hills_diesel == 205)
    check("gpp midwest diesel not invented", midwest_diesel == 199)
    check("gpp lpg not invented", partial["lpg"] == existing["lpg"])
    check("gpp partial sane", prices_sane(partial))

    try:
        merge_gpp_hills(None, gpp, now)
        check("gpp without prior zones rejected", False)
    except PriceError:
        check("gpp without prior zones rejected", True)

    stale_gpp = deepcopy(gpp)
    stale_gpp["gasoline"] = {"date": "2026-10-01", "npr": 200}
    stale_gpp["diesel"] = {"date": "2026-10-01", "npr": 200}
    try:
        merge_gpp_hills(existing, stale_gpp, now)
        check("stale gpp rejected", False)
    except PriceError:
        check("stale gpp rejected", True)

    blocked = _looks_blocked("<html><title>Just a moment...</title> cloudflare cdn-cgi/challenge</html>")
    check("cloudflare detector", blocked)
    check("normal page not blocked", not _looks_blocked("<html><h1>Petrol 200</h1></html>"))

    if failures:
        print(f"{len(failures)} failed")
        return 1
    print("self-test passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
