# Session Handoff — Fuel Info Nepal

For whoever (human or Claude session) picks this up next. Read this before touching `data.js` or `app.js` — it'll save you from re-deriving decisions already made and re-litigated once.

## What this is

A bilingual (Nepali/English) static dashboard tracking Nepal's 2026 LPG/petrol/diesel supply situation, built from real, individually-cited data — not the placeholder figures the original Claude-Design mockup shipped with. Plain HTML/CSS/JS, no framework, no build step. Repo: **git@github.com:shadowmonarchftw-star/InfoNp.git**, branch `main`. Not yet confirmed live on GitHub Pages — user was told how to enable it (Settings → Pages → main/root) but I haven't verified it's actually turned on.

## Current state (as of commit `a45a2b6`)

All three fuels (LPG, Petrol, Diesel) have working Overview pages with parallel layouts. LPG additionally has Notices, Provinces, Bottling plants, Timeline (with a real price-trend line chart), Report-an-issue (localStorage only, not a real backend), and Sources & method. Petrol/Diesel only have Overview + Depots/price-zones + Sources, because no fuel-specific shortage reporting exists for them — deliberately not padded out with fabricated content.

Every number in `data.js` carries a `sourceId`/`sourceIds` pointing at the `SOURCES` array, and every `SOURCES` entry carries a `kind`: `gov` (primary government publication), `govmedia` (state-owned broadcaster's own reporting), `assoc` (industry association), or `news` (independent press). This distinction is user-facing (colored tags on the Sources & method page) — the user explicitly pushed back once on news-sourced data being called "official," so don't blur this line back together.

## Hard-won lessons — read before editing data.js

1. **The user will ask "are you sure?" and mean it.** Twice in this session a number that looked plausible on first pass turned out to need real verification: (a) the 60-entry LPG bottling-plant list was originally pulled via `WebFetch`'s AI summarization — re-verified by `curl`-ing the raw HTML and parsing it deterministically with Python/regex, which is the standard to hold future data-gathering to; (b) petrol and diesel showing identical prices looked like a copy-paste bug but was re-confirmed live from NOC's own pages — it's real, NOC just priced them the same from 2 Aug 2026 onward.
2. **Two Kathmandu Post articles disagree** on Chaitra/Baisakh/Jestha 2026 LPG import tonnage (10 Sep article: 38,800/32,056/33,842 t; 11 Aug article citing NOC's own MD: 48,327/46,503/49,816 t). Neither could be resolved against primary Customs data (doesn't exist for those months — Customs' monthly HS-code releases only started with Shrawan FY2083/84). Do **not** silently pick one on a future edit — the dashboard shows both, with the alternate marked by a dashed red line on the import chart. If better primary data surfaces later, replace both with it and remove the discrepancy note.
3. **Bhadra 2083's monthly import figures do not exist yet** as of this session's 12 Sep 2026 research date, and this is expected to stay true until roughly 21 Sep 2026 (Customs published Shrawan's report 5 days into the following month). The import chart has an explicit "Not yet published" placeholder bar for it — don't just delete it because it looks like a gap; it's intentional and explained inline.
4. **Data arrays are newest-first, not oldest-first**, in `PETROL.history`/`DIESEL.history` (unlike `LPG_PRICE_HISTORY`, which is oldest-first). This already caused one real bug (a negative "average days between price updates" in the Petrol/Diesel overview) — sort explicitly before doing date-diff math, don't assume order.
5. **This is a static snapshot, not a live feed.** Nothing auto-refreshes. The user asked about this directly; I told them a real daily-refresh version would need a scheduled scraper — that has **not** been built. If asked to build it, that's new scope (see Open items below).

## Open items / things the user hasn't asked for yet but might

- No scheduled/automated re-fetch job exists. If the user wants genuinely daily-updating data, that's a new build (cron/scheduled task hitting NOC + Customs, updating `data.js`, committing, pushing).
- Ministry of Finance (Economic Survey) and Nepal Rastra Bank (monthly macroeconomic report) were attempted as additional primary sources but not successfully fetched (NRB page timed out / too large; didn't retry with a different method). Department of Customs and NOC are the primary sources actually in use.
- GitHub Pages has not been confirmed enabled/live — only instructions were given.
- Month names in charts (Falgun, Chaitra, etc.) stay in Roman script even in Nepali UI mode — a minor inconsistency, not fixed.
- `noc.org.np` publishes a "Stock Report" PDF (`noc.org.np/publicView/fileData/79`) that was noticed but never parsed — could be a real additional source if per-product stock data turns out to be in there.

## How to resume work

```bash
cd gas-dashboard
python3 -m http.server 4173   # or use the Claude Browser preview_start tool with .claude/launch.json's "gas-dashboard" config
```
Then edit `data.js` (all data + citations) or `app.js` (all rendering logic + state). `styles.css` is the design system; `index.html` is just the shell. Commit with the `Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>` trailer per the user's standing attribution instruction, and push to `origin main` directly — the user has approved pushes to this repo repeatedly this session without asking each time.
