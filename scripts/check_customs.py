#!/usr/bin/env python3
"""Check whether Department of Customs has published a new monthly FTS file.

Does not invent tonnage. If a new month appears on the index, opens a GitHub
Issue so a human (or a follow-up parse) can add HS 27111910 to data.js.
"""
from __future__ import annotations

import json
import os
import re
import ssl
import urllib.request
from datetime import datetime, timezone, timedelta
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATE_PATH = ROOT / "data" / "customs-index-seen.json"
INDEX_URL = "https://customs.gov.np/category/foreign-trade-statistics2083-084-"
UA = "FuelInfoNepal/1.0 (+https://github.com/shadowmonarchftw-star/InfoNp)"
NPT = timezone(timedelta(hours=5, minutes=45))

KNOWN = {
    "shrawan",
    "श्रावण",
    "shrawan 2083",
}


def fetch(url: str) -> str | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for ctx in (ssl.create_default_context(), ssl._create_unverified_context()):
        try:
            with urllib.request.urlopen(req, timeout=45, context=ctx) as resp:
                return resp.read().decode("utf-8", "replace")
        except Exception:
            continue
    return None


def links(html: str) -> list[dict]:
    out = []
    for href, inner in re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>([\s\S]*?)</a>', html, flags=re.I):
        text = unescape(re.sub(r"<[^>]+>", " ", inner))
        text = re.sub(r"\s+", " ", text).strip()
        if not text:
            continue
        low = text.lower()
        if "fts" in low or "foreign trade" in low or "भन्सार" in text or any(
            m in low for m in ("bhadra", "ashwin", "kartik", "shrawan", "भदौ", "आश्विन")
        ):
            out.append({"text": text, "href": href})
    # dedupe
    seen = set()
    uniq = []
    for row in out:
        key = (row["text"], row["href"])
        if key in seen:
            continue
        seen.add(key)
        uniq.append(row)
    return uniq


def gh_request(method: str, path: str, body: dict | None = None):
    token = os.environ.get("GITHUB_TOKEN")
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not token or not repo:
        print("no GitHub token; writing state only")
        return None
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
    html = fetch(INDEX_URL)
    if not html:
        print("could not fetch customs index")
        return 0
    items = links(html)
    prev = []
    if STATE_PATH.exists():
        prev = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    prev_keys = {(p["text"], p["href"]) for p in prev}
    new = [i for i in items if (i["text"], i["href"]) not in prev_keys]

    STATE_PATH.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    interesting = [
        i
        for i in new
        if re.search(r"bhadra|ashwin|kartik|भदौ|आश्विन|कात्तिक|fts", i["text"], re.I)
        and not re.search(r"shrawan|श्रावण", i["text"], re.I)
    ]
    if not interesting:
        print("no new customs month on the index")
        return 0

    lines = [
        "Department of Customs index has a new file. Do **not** copy a news figure — parse HS 27111910 from the Excel.",
        f"Index: {INDEX_URL}",
        "",
    ]
    for i in interesting:
        lines.append(f"- {i['text']}")
        lines.append(f"  {i['href']}")
    issue = gh_request(
        "POST",
        f"/repos/{os.environ.get('GITHUB_REPOSITORY', '')}/issues",
        {
            "title": f"Customs FTS may be out ({datetime.now(NPT).strftime('%Y-%m-%d')})",
            "body": "\n".join(lines),
        },
    )
    if issue:
        print("opened issue", issue.get("html_url", ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
