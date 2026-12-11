#!/usr/bin/env python3
"""Scan a short list of RSS feeds for fuel-related headlines.

Opens a GitHub Issue when new matching items appear. Never writes notices
into data.js — a person still has to cite and merge.

Also rewrites data/fuel-status.js. The top-bar shortage label is that file:
a fuel shows "Critical shortage" only while a shortage headline from the
watched feeds is still inside the last 14 days, and drops back when those
headlines age out. Free: uses GITHUB_TOKEN only, no LLM API.
"""
from __future__ import annotations

import json
import os
import re
import ssl
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta, date
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEEN_PATH = ROOT / "data" / "news-seen.json"
STATUS_PATH = ROOT / "data" / "fuel-status.js"
WINDOW_DAYS = 21
CRITICAL_DAYS = 14

UA = "FuelInfoNepal/1.0 (+https://github.com/shadowmonarchftw-star/InfoNp)"
NPT = timezone(timedelta(hours=5, minutes=45))

FEEDS = [
    "https://kathmandupost.com/rss",
    "https://english.onlinekhabar.com/feed",
    "https://myrepublica.nagariknetwork.com/feed",
    "https://risingnepaldaily.com/rss",
]

KEYWORDS = re.compile(
    r"\b(lpg|lp gas|cooking gas|cylinder|petrol|diesel|kerosene|"
    r"nepal oil|noc\b|fuel shortage|gas shortage|krishnabhir|"
    r"prithvi highway|bottling)\b",
    re.I,
)

MAX_NEW = 12

SHORTAGE_RE = re.compile(
    r"\b(shortage|scarce|scarcity|queues?|queueing|crisis|ration(?:ing)?|hoard(?:ing)?)\b",
    re.I,
)
EASING_RE = re.compile(
    r"\b(eas(?:e|es|ed|ing)|resumes?|resumed|normal supply|shortage ends)\b",
    re.I,
)
LABELS = {
    "critical": ("गम्भीर अभाव", "Critical shortage", "#DC143C"),
    "watch": ("अभाव रिपोर्ट", "Shortage reported", "#C86A00"),
    "easing": ("अभाव घट्दै", "Shortage easing", "#0B6E99"),
    "regular": ("अभाव रिपोर्ट छैन", "No current shortage reports", "#1F7A4D"),
}


def fetch(url: str) -> str | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for ctx in (ssl.create_default_context(), ssl._create_unverified_context()):
        try:
            with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
                return resp.read().decode("utf-8", "replace")
        except Exception:
            continue
    return None


def text(el) -> str:
    if el is None or el.text is None:
        return ""
    return unescape(re.sub(r"\s+", " ", el.text)).strip()


def parse_rss(xml: str) -> list[dict]:
    try:
        root = ET.fromstring(xml)
    except ET.ParseError:
        return []
    items = []
    for item in root.findall(".//item"):
        title = text(item.find("title"))
        link = text(item.find("link"))
        if not title or not link:
            continue
        blob = title + " " + text(item.find("description"))
        if not KEYWORDS.search(blob):
            continue
        desc = text(item.find("description"))
        items.append({
            "title": title,
            "url": link,
            "date": text(item.find("pubDate")),
            "description": desc,
        })
    return items


def item_day(raw: str, today: date) -> date:
    if not raw:
        return today
    try:
        dt = parsedate_to_datetime(raw)
    except (TypeError, ValueError, IndexError):
        return today
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(NPT).date()


def tone_of(blob: str) -> str | None:
    """Easing wins when a headline says the shortage is easing."""
    if EASING_RE.search(blob):
        return "easing"
    if SHORTAGE_RE.search(blob):
        return "shortage"
    return None


def fuels_of(blob: str) -> list[str]:
    text_l = blob.lower()
    found = []
    if re.search(r"lpg|lp gas|cooking gas|cylinder|gas shortage", text_l):
        found.append("lpg")
    if re.search(r"\bpetrol\b", text_l):
        found.append("petrol")
    if re.search(r"\bdiesel\b", text_l):
        found.append("diesel")
    if not found and re.search(r"fuel shortage|petroleum shortage", text_l):
        return ["lpg", "petrol", "diesel"]
    return found


def load_signals() -> list[dict]:
    if not STATUS_PATH.exists():
        return []
    raw = STATUS_PATH.read_text(encoding="utf-8")
    m = re.search(r"const FUEL_STATUS_LIVE = (\{.*\})\s*;\s*$", raw, re.S)
    if not m:
        return []
    try:
        data = json.loads(m.group(1))
    except json.JSONDecodeError:
        return []
    signals = data.get("signals")
    return signals if isinstance(signals, list) else []


def decide(events: list[dict], today: date) -> str:
    recent = []
    for event in events:
        try:
            day = datetime.strptime(event["date"], "%Y-%m-%d").date()
        except (KeyError, TypeError, ValueError):
            continue
        age = (today - day).days
        if 0 <= age <= WINDOW_DAYS and event.get("tone") in ("shortage", "easing"):
            recent.append((day, event["tone"]))
    if not recent:
        return "regular"
    recent.sort(reverse=True)
    if recent[0][1] == "easing":
        return "easing"
    shortage_days = [day for day, tone in recent if tone == "shortage"]
    if not shortage_days:
        return "regular"
    age = (today - max(shortage_days)).days
    return "critical" if age <= CRITICAL_DAYS else "watch"


def write_status(signals: list[dict], today: date) -> None:
    fuels = {}
    for fuel in ("lpg", "petrol", "diesel"):
        key = decide([s for s in signals if s.get("fuel") == fuel], today)
        ne, en, color = LABELS[key]
        fuels[fuel] = {"key": key, "ne": ne, "en": en, "color": color}
    payload = {
        "checked": today.isoformat(),
        "windowDays": WINDOW_DAYS,
        "fuels": fuels,
        "signals": signals,
    }
    body = json.dumps(payload, ensure_ascii=False, indent=2)
    STATUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATUS_PATH.write_text(
        "/* Generated by scripts/scan_news.py — shortage label from recent headlines. */\n"
        "const FUEL_STATUS_LIVE = "
        + body
        + ";\n"
        + "if (typeof FUEL_STATUS !== \"undefined\" && FUEL_STATUS_LIVE.fuels) {\n"
        + "  for (const fuel of [\"lpg\", \"petrol\", \"diesel\"]) {\n"
        + "    const row = FUEL_STATUS_LIVE.fuels[fuel];\n"
        + "    if (row) FUEL_STATUS[fuel] = { key: row.key, color: row.color, ne: row.ne, en: row.en };\n"
        + "  }\n"
        + "}\n",
        encoding="utf-8",
    )
    summary = " ".join(f"{fuel}={fuels[fuel]['key']}" for fuel in ("lpg", "petrol", "diesel"))
    print(f"wrote data/fuel-status.js  {summary}")


def update_status(found: list[dict], today: date) -> None:
    signals = []
    seen = set()
    for old in load_signals():
        url = old.get("url")
        fuel = old.get("fuel")
        key = (url, fuel)
        if not url or fuel not in ("lpg", "petrol", "diesel") or key in seen:
            continue
        try:
            day = datetime.strptime(old["date"], "%Y-%m-%d").date()
        except (KeyError, TypeError, ValueError):
            continue
        if (today - day).days > WINDOW_DAYS or old.get("tone") not in ("shortage", "easing"):
            continue
        seen.add(key)
        signals.append({
            "fuel": fuel,
            "tone": old["tone"],
            "date": old["date"],
            "title": old.get("title") or "",
            "url": url,
        })
    for item in found:
        blob = f"{item['title']} {item.get('description') or ''}"
        tone = tone_of(blob)
        if not tone:
            continue
        day = item_day(item.get("date") or "", today)
        if (today - day).days > WINDOW_DAYS or (today - day).days < 0:
            continue
        for fuel in fuels_of(blob):
            key = (item["url"], fuel)
            if key in seen:
                continue
            seen.add(key)
            signals.append({
                "fuel": fuel,
                "tone": tone,
                "date": day.isoformat(),
                "title": item["title"],
                "url": item["url"],
            })
    write_status(signals, today)


def gh_request(method: str, path: str, body: dict | None = None):
    token = os.environ.get("GITHUB_TOKEN")
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not token or not repo:
        raise SystemExit("GITHUB_TOKEN and GITHUB_REPOSITORY are required to open issues")
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": UA,
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def self_test() -> int:
    today = date(2026, 12, 11)
    failures = []

    def check(name: str, cond: bool) -> None:
        print(("ok  " if cond else "FAIL ") + name)
        if not cond:
            failures.append(name)

    check("easing wins", tone_of("LPG shortage eases in Kathmandu") == "easing")
    check("shortage", tone_of("LP gas shortage deepens in Simikot") == "shortage")
    check("price story is not a shortage", tone_of("NOC keeps fuel prices unchanged") is None)
    check("gas shortage is lpg", fuels_of("Gas shortage hits the Valley") == ["lpg"])
    check("generic fuel shortage hits all", fuels_of("Fuel shortage after the highway block") == ["lpg", "petrol", "diesel"])
    check("no recent shortage", decide([], today) == "regular")
    check(
        "fresh shortage is critical",
        decide([{"date": "2026-12-05", "tone": "shortage"}], today) == "critical",
    )
    check(
        "old shortage is watch",
        decide([{"date": "2026-11-25", "tone": "shortage"}], today) == "watch",
    )
    check(
        "later easing clears critical",
        decide(
            [
                {"date": "2026-12-01", "tone": "shortage"},
                {"date": "2026-12-08", "tone": "easing"},
            ],
            today,
        )
        == "easing",
    )
    check(
        "aged out",
        decide([{"date": "2026-10-01", "tone": "shortage"}], today) == "regular",
    )
    if failures:
        print(f"{len(failures)} failed")
        return 1
    print("self-test passed")
    return 0


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "--self-test":
        return self_test()

    seen = []
    if SEEN_PATH.exists():
        seen = json.loads(SEEN_PATH.read_text(encoding="utf-8"))
    seen_urls = {row["url"] for row in seen}

    found = []
    ok_feeds = 0
    for feed in FEEDS:
        xml = fetch(feed)
        if not xml:
            print("skip feed (fetch failed):", feed)
            continue
        ok_feeds += 1
        found.extend(parse_rss(xml))

    if ok_feeds:
        update_status(found, datetime.now(NPT).date())
    else:
        print("no feeds reached; shortage label left unchanged")

    new = []
    for item in found:
        if item["url"] in seen_urls:
            continue
        seen_urls.add(item["url"])
        new.append(item)
        seen.append({"url": item["url"], "title": item["title"], "seenAt": datetime.now(NPT).strftime("%Y-%m-%d")})

    SEEN_PATH.parent.mkdir(parents=True, exist_ok=True)
    # Keep the file from growing forever.
    SEEN_PATH.write_text(json.dumps(seen[-400:], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if not new:
        print("no new fuel headlines")
        return 0

    if not os.environ.get("GITHUB_TOKEN") or not os.environ.get("GITHUB_REPOSITORY"):
        print(f"{len(new)} new headlines; not opening an issue (no GITHUB_TOKEN)")
        return 0

    new = new[:MAX_NEW]
    lines = [
        "Automated RSS scan (no LLM). None of these have been added to the dashboard.",
        "Only merge a notice after opening the link and citing it in `data.js`.",
        "",
    ]
    for item in new:
        date = item["date"] or ""
        lines.append(f"- {item['title']}")
        lines.append(f"  {item['url']}" + (f" · {date}" if date else ""))
    body = "\n".join(lines)
    title = f"News candidates {datetime.now(NPT).strftime('%Y-%m-%d')} ({len(new)})"
    issue = gh_request(
        "POST",
        f"/repos/{os.environ['GITHUB_REPOSITORY']}/issues",
        {"title": title, "body": body},
    )
    print("opened issue", issue.get("html_url", ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
