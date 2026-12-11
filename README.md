# Fuel Info Nepal

Independent bilingual (Nepali / English) dashboard for Nepal’s LPG, petrol and diesel prices and supply.

Not a government website. Every figure is cited. Live NOC prices are re-fetched daily by GitHub Actions.

**Site:** [shadowmonarchftw-star.github.io/InfoNp](https://shadowmonarchftw-star.github.io/InfoNp/)

**No build step, no framework, no backend.** Plain HTML/CSS/JS.

Maintained by [ShadowMonarch](https://github.com/shadowmonarchftw-star).

## What updates automatically

| Job | Schedule | What it does |
|---|---|---|
| **Daily fuel data** | ~06:00 Nepal time, or *Run workflow* | Writes `data/noc-prices.js` and commits if prices (or the last-checked stamp) changed. Reads [noc.org.np](https://noc.org.np/lpg) when the runner can reach it, then [Hamro Patro's depot-zone table](https://www.hamropatro.com/en/fuel). If both are blocked, [GlobalPetrolPrices Nepal](https://www.globalpetrolprices.com/Nepal/) supplies the headline petrol and diesel rate for the Kathmandu/Pokhara/Dipayal zone only. Other zones and LPG stay at their last good values. If every source fails, the previous file is kept and the job fails. Also scans news RSS and opens a GitHub Issue for new fuel headlines — it does **not** write notices by itself. The same run sets the top shortage label from those headlines over the last 21 days, then drops the label when they age out. |
| **Customs FTS check** | 20th–26th of each month | Watches the Department of Customs publication index and opens an Issue when a new monthly file appears. |
| **Deploy GitHub Pages** | On every push to `main` | Publishes the site. |

Notices, timeline, and province status stay human-cited (last researched 12 Sep 2026) until someone edits `data.js`.

## Data sources (short)

| What | Source |
|---|---|
| LPG / petrol / diesel prices | Nepal Oil Corporation (`noc.org.np/lpg`, `/petrol`, `/diesel`) when reachable. Next, Hamro Patro's three depot zones. If those hosts block the runner, [GlobalPetrolPrices Nepal](https://www.globalpetrolprices.com/Nepal/) updates only the Kathmandu/Pokhara/Dipayal petrol and diesel rates. Terai, Surkhet/Dang, and LPG are not guessed. |
| Shrawan 2083/84 LPG import tonnage (HS 27111910) | Department of Customs, Foreign Trade Statistics |
| 60 LPG bottling plants | Nepal L.P. Gas Industry Association (`lpgnepal.org/members`) |
| NOC depots / price zones | Derived from NOC’s own price-zone lists |
| Shortage events, notices, timeline | Named news outlets, each linked on **Sources & method** |

Sources are tagged `gov` / `govmedia` / `assoc` / `news` in the UI. News is never labelled as an official government figure.

## Run locally

```bash
python3 -m http.server 4173
# open http://localhost:4173
```

Or double-click `index.html`.

## If GitHub Actions shows Failed

1. **Repo must be public** for free GitHub Pages. Private Pages needs a paid GitHub plan.
2. Open **Settings → Pages**. Under *Build and deployment → Source*, choose **GitHub Actions**.
3. Open the failed **Deploy GitHub Pages** run. If it says *Waiting for review* / *Review deployments*, click **Approve**.
4. **Actions → Deploy GitHub Pages → Run workflow** (or push to `main`) to try again.
5. **Actions → Daily fuel data → Run workflow** to refresh prices on demand.

## Honesty notes

- Per-depot cylinder stock and a government province-level shortage index are **not published**. This site does not invent them.
- Petrol and diesel only have Overview + Depots, because no fuel-specific shortage notices were found.
- Valley daily demand is reported as 35,000–40,000 or 100,000 depending on the article; this dashboard uses the more frequently repeated 40,000 and says so.
- Two Kathmandu Post articles disagree on Chaitra/Baisakh/Jestha 2026 import tonnes. Both are shown until Customs primary data replaces them.

## License

Code (`index.html`, `styles.css`, `app.js`, `data.js` structure) — use as you like. The data is from NOC, Customs, LPGNEPAL.ORG and named news outlets; credit them if you republish.
