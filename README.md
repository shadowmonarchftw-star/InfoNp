# Nepal Gas Dashboard

A bilingual (Nepali/English) dashboard tracking Nepal's 2026 fuel supply situation — LPG, petrol and diesel — built from cited real data, not sample figures.

**No build step, no framework, no backend.** Plain HTML/CSS/JS. Open `index.html` or serve the folder with any static file server.

## Data sources (short version)

| What | Source | Verified |
|---|---|---|
| LPG / petrol / diesel prices, current + history | Nepal Oil Corporation (`noc.org.np/lpg`, `/petrol`, `/diesel`) | Parsed directly from raw HTML on 12 Sep 2026 |
| Shrawan 2083/84 LPG import volume, value, customs revenue (HS 27111910) | **Department of Customs, Government of Nepal** — official Foreign Trade Statistics Excel release (`customs.gov.np/content/1139/ftskkksss/`) | Downloaded and parsed directly with `openpyxl` on 12 Sep 2026 — 57,334.106 t, within 0.03% of the figure news reporting cited for the same month |
| 60 LPG bottling plants + districts | Nepal L.P. Gas Industry Association (`lpgnepal.org/members`) | Parsed directly from raw HTML on 12 Sep 2026 — 60/60 entries matched byte-for-byte |
| NOC's own 13 fuel depots | Derived from NOC's price-zone groupings | Same source as prices above |
| Notices, timeline, minister resignation, Krishnabhir highway collapse | The Kathmandu Post, OnlineKhabar, Rising Nepal Daily, Ratopati, myRepublica, Khabarhub, Radio Nepal, Peoples' Review, The Tribune, Spotlight Nepal, Nepalnews, Bajarko Chirfar | Cross-corroborated across 3+ independent outlets for the major events; single-source for some minor figures (marked in `data.js` / the Sources & Method page) |
| Province-level "status" (critical/watch/regular/easing) | This dashboard's own analysis (bottling-plant count + cited reporting) | **Not** an official government metric — labelled as such in the UI |

Every source in `data.js` now carries a `kind`: `gov` (a ministry/department/state enterprise's own publication), `govmedia` (a state-owned broadcaster's reporting), `assoc` (the industry association), or `news` (independent press). Breakdown as of this writing: **7 government, 3 state media, 1 industry association, 18 independent news** — visible with a colored tag next to every citation on the Sources & method page.

Full citation list with dates and links: open the app and go to **Sources & method**, or read `data.js` directly — every notice/timeline/province entry carries a `sourceIds` field pointing at the `SOURCES` array.

## Known limitations / honesty notes

- **NOC prices refresh daily. Notices do not.** A GitHub Action parses `noc.org.np/lpg`, `/petrol` and `/diesel` every morning and writes `data/noc-prices.js`. Notices, timeline, and province status are still human-cited research (last researched 12 Sep 2026) — the Action will open a GitHub Issue when fuel-related headlines appear, but it will not invent a notice.
- **Per-depot cylinder stock, hour-by-hour queue length, and a province-level shortage index do not exist as public data in Nepal.** The original design mockup this was built from had invented placeholder numbers for these. This build removes them rather than inventing replacements, and says so on-screen (Bottling plants view, Provinces disclaimer, Sources & method).
- **Petrol and diesel currently only have Overview + Depot/price-zone tabs.** No petrol/diesel-specific shortage notices were found in this research round — that itself is stated in the UI rather than silently reusing LPG's crisis narrative for a different fuel.
- News sources disagree on Kathmandu Valley's daily LPG demand (35,000–40,000 vs. 100,000 depending on the article and date). This dashboard uses the more frequently repeated 40,000 figure and says so.

## Running locally

```bash
python3 -m http.server 4173
# then open http://localhost:4173
```

or just double-click `index.html` (everything is relative paths, no CORS-sensitive fetches).

## Deploying

GitHub Pages is deployed from `main` by `.github/workflows/pages.yml`. After the first successful run the site is at `https://shadowmonarchftw-star.github.io/InfoNp/`.

If the Pages environment asks for approval the first time, open the Actions tab → the failed/waiting **Deploy GitHub Pages** job → **Review deployments**.

## Updating the data

- **NOC prices** — automatic. `scripts/update_noc_prices.py` runs daily (`15 0 * * *` UTC ≈ 06:00 NPT) and on manual *Run workflow*. It only parses NOC HTML; it does not call an LLM.
- **News** — `scripts/scan_news.py` scans RSS feeds and opens a GitHub Issue if something new matches fuel keywords. A person still has to cite and add a notice in `data.js`.
- **Customs monthly FTS** — `scripts/check_customs.py` watches the publication index around the 20th–26th and opens an Issue when a new month appears. Parse HS 27111910 from the Excel; do not copy a news figure.
- **Everything else** (notices, timeline, plants, sources) still lives in `data.js`. Edit the value, update `asOf`/`date`, keep `sourceId`.

## License

Code here (`index.html`, `styles.css`, `app.js`, `data.js`'s structure) — do what you like with it. The data itself is sourced from third parties (NOC, LPGNEPAL.ORG, various news outlets) — credit them if you republish it, and note that a live NOC price page may have moved on since 12 Sep 2026.
