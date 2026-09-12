#!/usr/bin/env python3
"""Scan a short list of RSS feeds for fuel-related headlines.

Opens a GitHub Issue when new matching items appear. Never writes notices
into data.js — a person still has to cite and merge. Free: uses GITHUB_TOKEN
only, no LLM API.
"""
from __future__ import annotations

import json
import os
import re
import ssl
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEEN_PATH = ROOT / "data" / "news-seen.json"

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
        items.append({"title": title, "url": link, "date": text(item.find("pubDate"))})
    return items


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


def main() -> int:
    seen = []
    if SEEN_PATH.exists():
        seen = json.loads(SEEN_PATH.read_text(encoding="utf-8"))
    seen_urls = {row["url"] for row in seen}

    found = []
    for feed in FEEDS:
        xml = fetch(feed)
        if not xml:
            print("skip feed (fetch failed):", feed)
            continue
        found.extend(parse_rss(xml))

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
