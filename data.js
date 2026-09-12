/*
  Nepal LPG Supply Dashboard — real data layer.

  Every figure below is sourced from a specific named publication and date.
  Nothing here is simulated. Where official government data does not exist
  at the granularity the original mockup implied (e.g. live per-depot
  cylinder stock, hour-by-hour queue length), that field is simply omitted
  or marked as "not publicly published" rather than invented — see
  provinces[].dataGap and the Sources & Method view.

  Retrieved: 12 Sep 2026.
*/

// kind: "gov" = primary government data/document (a ministry, department,
// or state enterprise publishing its own figures) · "govmedia" = a
// state-owned broadcaster/newspaper's own reporting (editorial, not a
// primary data release) · "news" = independent press.
const SOURCES = [
  { id: "noc-lpg", kind: "gov", name: "Nepal Oil Corporation — official LPG price list", org: "Nepal Oil Corporation (NOC)", url: "https://noc.org.np/lpg" },
  { id: "noc-import", kind: "gov", name: "Nepal Oil Corporation — import & sales statistics", org: "Nepal Oil Corporation (NOC)", url: "https://noc.org.np/import" },
  { id: "noc-bottlers", kind: "gov", name: "Nepal Oil Corporation — registered LPG bottler list", org: "Nepal Oil Corporation (NOC)", url: "https://noc.org.np/pages?id=40" },
  { id: "lpgnepal", kind: "assoc", name: "Nepal L.P. Gas Industry Association — member bottling plants", org: "Nepal L.P. Gas Industry Association", url: "https://lpgnepal.org/members" },
  { id: "kp-0910", kind: "news", name: "“Consumers struggle with declining LPG import, transport disruption”", org: "The Kathmandu Post", date: "2026-09-10", url: "https://kathmandupost.com/money/2026/09/10/consumers-struggle-with-declining-lpg-import-transport-disruption" },
  { id: "kp-0906", kind: "news", name: "“LPG crisis deepens in Kathmandu, restaurants on the brink”", org: "The Kathmandu Post", date: "2026-09-06", url: "https://kathmandupost.com/money/2026/09/06/lpg-crisis-deepens-in-kathmandu-restaurants-on-the-brink" },
  { id: "kp-0903", kind: "news", name: "“Krishnabhir collapse disrupts LPG supply to Kathmandu”", org: "The Kathmandu Post", date: "2026-09-03", url: "https://kathmandupost.com/money/2026/09/03/krishnabhir-collapse-disrupts-lpg-supply-to-kathmandu" },
  { id: "kp-0204", kind: "news", name: "“Valley short on LPG as refinery maintenance, transport delays bite”", org: "The Kathmandu Post", date: "2026-02-04", url: "https://kathmandupost.com/money/2026/02/04/valley-short-on-lpg-as-refinery-maintenance-transport-delays-bite" },
  { id: "kp-0811", kind: "news", name: "“LPG imports are up. Why are consumers still queuing for it?” — monthly import figures quoting NOC managing director Nagendra Sah", org: "The Kathmandu Post", date: "2026-08-11", url: "https://kathmandupost.com/money/2026/08/11/lpg-imports-are-up-why-are-consumers-still-queuing-for-it" },
  { id: "ok-flood", kind: "news", name: "“Cooking gas shortage worsens as flood-hit roads disrupt supply to Kathmandu”", org: "OnlineKhabar English News", date: "2026-09-02", url: "https://english.onlinekhabar.com/gas-shortage-worse-after-flood.html" },
  { id: "ok-resign", kind: "news", name: "“Industry Minister Gauri Kumari Yadav resigns amid controversial remarks on LPG shortage”", org: "OnlineKhabar English News", date: "2026-09-10", url: "https://english.onlinekhabar.com/industry-minister-gauri-kumari-yadav-resigns-amid-controversial-remarks-on-lpg-shortage.html" },
  { id: "ok-rules", kind: "news", name: "“New rules introduced as cooking gas supply is disrupted”", org: "OnlineKhabar English News", date: "2026-09-02", url: "https://english.onlinekhabar.com/new-rules-cooking-gas-supply.html" },
  { id: "ok-id", kind: "news", name: "“Government allows any-brand LPG cylinder exchange in Kathmandu, warns of action over artificial shortages”", org: "OnlineKhabar English News", date: "2026-08-15", url: "https://english.onlinekhabar.com/government-allows-any-brand-lpg-cylinder-exchange-in-kathmandu-warns-of-action-over-artificial-shortages.html" },
  { id: "ok-87k", kind: "news", name: "“Over 80,000 LPG cylinders brought into Kathmandu via alternative routes”", org: "OnlineKhabar English News", date: "2026-09-06", url: "https://english.onlinekhabar.com/lpg-cylinders-brought-kathmandu.html" },
  { id: "kpost-idback", kind: "news", name: "“NOC faces backlash over ID requirement for LPG buyers”", org: "The Kathmandu Post", date: "2026-08-15", url: "https://kathmandupost.com/money/2026/08/15/noc-faces-backlash-over-id-requirement-for-lpg-buyers" },
  { id: "spotlight-imports", kind: "news", name: "“Nepal Oil Corporation Increased LPG Imports”", org: "New Spotlight Magazine", date: "2026-08-13", url: "https://www.spotlightnepal.com/2026/08/13/nepal-oil-corporation-increased-lpg-imports/" },
  { id: "rising-imports", kind: "govmedia", name: "“LPG imports increased from India”", org: "Rising Nepal Daily (government-owned)", date: "2026-08-13", url: "https://risingnepaldaily.com/news/84938" },
  { id: "radio-88k", kind: "govmedia", name: "“Some 88 thousand gas cylinders enter Kathmandu via alternative routes in three days”", org: "Radio Nepal Online (Public Service Broadcasting)", date: "2026-09-06", url: "https://radionepalonline.com/en/2026/09/06/435518.html" },
  { id: "radio-price-cut", kind: "govmedia", name: "“NOC Slashes Fuel Prices; LPG Cheaper by Rs 100 per Cylinder”", org: "Radio Nepal Online (Public Service Broadcasting)", date: "2026-07-01", url: "https://radionepalonline.com/en/2026/07/01/431943.html" },
  { id: "myrepublica-full", kind: "news", name: "“NOC resumes selling of fully-filled LP gas from Wednesday; per cylinder costs Rs 2,060”", org: "myRepublica / Nagarik Network", date: "2026-07-15", url: "https://myrepublica.nagariknetwork.com/news/noc-resumes-selling-of-fully-filled-lp-gas-from-wednesday-per-cylinder-cost-32-37.html" },
  { id: "bajarko-commercial", kind: "news", name: "“Kathmandu Hotels and Restaurants Cannot Buy LP Gas for Now Due to Supply Disruption”", org: "Bajarko Chirfar English", date: "2026-09-02", url: "https://eng.bajarkochirfar.com/2026/09/02/kathmandu-hotels-restaurants-gas-supply-stopped-krishnabhir/" },
  { id: "peoplesreview-87k", kind: "news", name: "“Above 87 thousand LPG cylinders brought into Kathmandu”", org: "Peoples’ Review", date: "2026-09-06", url: "https://peoplesreview.com.np/2026/09/06/above-87-thousand-lpg-cylinders-brought-into-kathmandu/" },
  { id: "nepalnews-simikot", kind: "news", name: "“LP gas shortage deepens in Simikot” (headline; full text not retrievable at research time)", org: "Nepalnews English", url: "https://english.nepalnews.com/s/nation/lp-gas-shortage-deepens-in-simikot/" },
  { id: "tribune-resign", kind: "news", name: "“Nepal’s Commerce and Industry Minister resigns; third resignation from Balen Shah’s cabinet”", org: "The Tribune", date: "2026-09-10", url: "https://www.tribuneindia.com/news/balen-shah/nepals-commerce-and-industry-minister-resigns-third-resignation-from-balen-shahs-cabinet" },
  { id: "noc-petrol", kind: "gov", name: "Nepal Oil Corporation — official petrol (MS) price list", org: "Nepal Oil Corporation (NOC)", url: "https://noc.org.np/petrol" },
  { id: "noc-diesel", kind: "gov", name: "Nepal Oil Corporation — official diesel (HSD) price list", org: "Nepal Oil Corporation (NOC)", url: "https://noc.org.np/diesel" },
  { id: "ok-reroute", kind: "news", name: "“Petroleum supplies to Kathmandu rerouted after Prithvi Highway blockage”", org: "OnlineKhabar English News", date: "2026-09-04", url: "https://english.onlinekhabar.com/petroleum-supply-ktm-rerouted.html" },
  { id: "customs-fts-shrawan", kind: "gov", name: "Foreign Trade Statistics, FY 2083/84 — Shrawan (mid-Jul–mid-Aug 2026), Table 5: Imports by Commodity, HS 27111910 “Liquidified Petroleum Gas (LPG)”", org: "Department of Customs, Government of Nepal", date: "2026-08-21", url: "https://customs.gov.np/content/1139/ftskkksss/" },
  { id: "customs-fts-category", kind: "gov", name: "Foreign Trade Statistics publication index, FY 2083/84 (checked for a Bhadra release — none published yet)", org: "Department of Customs, Government of Nepal", date: "2026-09-12", url: "https://customs.gov.np/category/foreign-trade-statistics2083-084-" },
  { id: "sharehub-bhadra26", kind: "news", name: "“Nepal Imports 128,332 LPG Cylinders in a Single Day” (aggregating Corporate Samachar)", org: "ShareHub Nepal", date: "2026-09-11", url: "https://sharehubnepal.com/news/182145-corporatesamacharcom-nepal-imports-128332-cylinders-of-lpg-in-one-day" }
];

const src = (id) => SOURCES.find((s) => s.id === id);

// ---- National price & supply figures --------------------------------------

const PRICE = {
  official: { npr: 2060, kg: 14.2, asOf: "2026-09-02", sourceId: "noc-lpg" },
  officialHalf: { npr: 1030, kg: 7.1, asOf: "2026-07-01", sourceId: "noc-lpg" },
  transportSurcharge: { npr: 105.38, resultingNpr: 2165.38, asOf: "2026-09-10", sourceId: "kp-0910" },
  marketReportedRange: { nprLow: 2500, nprHigh: 3000, asOf: "2026-09-06", sourceId: "kp-0906" }
};

const DEMAND_SUPPLY = {
  kathmanduDailyDemand: { cylinders: 40000, asOf: "2026-09-06 – 09-10", sourceIds: ["kp-0906", "ok-87k"] },
  altRouteRelief: { cylinders: 87877, companies: 18, period: "3–6 Sep 2026", sourceIds: ["ok-87k", "peoplesreview-87k", "radio-88k"] },
  dailyAltRouteArrivals: [
    { date: "2026-09-04", cylinders: 24494 },
    { date: "2026-09-05", cylinders: 34134 },
    { date: "2026-09-06", cylinders: 29249 }
  ],
  altRouteArrivalsSourceId: "kp-0906"
};

// 1 standard cylinder = 14.2 kg. National monthly tonnes are only reported
// as tonnes by every source found (news or customs) — cylinder counts
// below are this dashboard's own derived conversion (tonnes*1000/14.2),
// clearly separate from the two *reported* cylinder counts we do have
// (nepalgunjCorridor.cylinders and bhadraSingleDay.cylinders, both quoted
// directly from a source, not derived).
const KG_PER_CYLINDER = 14.2;

const IMPORTS = {
  // Two Kathmandu Post articles report materially different tonnage for
  // the same three months (Chaitra/Baisakh/Jestha) — 38,800/32,056/33,842 t
  // (10 Sep article, "sold" framing) vs. 48,327/46,503/49,816 t (11 Aug
  // article, quoting NOC MD Nagendra Sah, "imported" framing). That's a
  // genuine discrepancy in the reporting, not a typo either dashboard
  // author could resolve without the underlying customs data for those
  // months (which, per Customs' own publication index, doesn't exist —
  // monthly HS-code releases only started with Shrawan 2083/84). Both
  // figures are kept, side by side, rather than silently picking one.
  nationalMonthly: [
    { period: "Mid-Feb – Mid-Mar 2026 (Falgun)", tonnes: 51109, sourceId: "kp-0910" },
    { period: "Mid-Mar – Mid-Apr 2026 (Chaitra)", tonnes: 38800, sourceId: "kp-0910", altTonnes: 48327, altSourceId: "kp-0811" },
    { period: "Mid-Apr – Mid-May 2026 (Baisakh)", tonnes: 32056, sourceId: "kp-0910", altTonnes: 46503, altSourceId: "kp-0811" },
    { period: "Mid-May – Mid-Jun 2026 (Jestha)", tonnes: 33842, sourceId: "kp-0910", altTonnes: 49816, altSourceId: "kp-0811" },
    // Ashadh has no primary customs release (see note above) — this is
    // NOC's own managing director's figure, the only source found for it.
    { period: "Mid-Jun – Mid-Jul 2026 (Ashadh)", tonnes: 47933, sourceId: "kp-0811" },
    // Primary Department of Customs figure (57,334.106 t) supersedes the
    // Kathmandu Post's secondhand 57,315 t for the same month — the two
    // are within 0.03% of each other, which is itself a useful sanity
    // check that the news reporting tracked the real customs data closely.
    { period: "Mid-Jul – Mid-Aug 2026 (Shrawan)", tonnes: 57334.106, priorYearTonnes: 44318, sourceId: "customs-fts-shrawan" }
  ],
  nationalMonthlySourceId: "kp-0910",
  // Bhadra 2083 (≈17 Aug – 16 Sep 2026) is the *current* month and has not
  // closed yet. Department of Customs published Shrawan's report on
  // 5 Bhadra — about 5 days after Shrawan ended — so a Bhadra report
  // would not be expected until roughly 5 Ashwin (≈21 Sep 2026), after
  // this dashboard's 12 Sep 2026 research cutoff. Checked the publication
  // index directly on 12 Sep 2026: no Bhadra file exists yet.
  bhadraNote: "No Department of Customs monthly report for Bhadra 2083 exists yet as of 12 Sep 2026 — Bhadra doesn't end until ~16 Sep, and Customs published Shrawan's figures 5 days into the following month, so a Bhadra report would be expected around 21 Sep 2026.",
  bhadraNoteSourceId: "customs-fts-category",
  // The one real, dated, reported cylinder figure that does fall inside
  // Bhadra: a single day's import total, not a monthly aggregate.
  bhadraSingleDay: {
    date: "2026-09-11 (Bhadra 26, 2083)", tonnes: 1822.3, cylinders: 128332,
    sourceId: "sharehub-bhadra26"
  },
  customsShrawanLPG: {
    hsCode: "27111910", description: "Liquidified Petroleum Gas (LPG)",
    kg: 57334106, valueRsThousand: 8469228.80875, revenueRsThousand: 1579533.919,
    period: "Shrawan 2083/84 (mid-Jul–mid-Aug 2026)", sourceId: "customs-fts-shrawan"
  },
  nepalgunjCorridor: {
    shrawanTonnes: 4980, ashadhTonnes: 3636,
    tankers: 277, cylinders: 351790,
    sourceIds: ["spotlight-imports", "rising-imports"]
  },
  annualOfficial: [
    { fy: "2076/77 (2019/20)", lpgMT: 449063 },
    { fy: "2077/78 (2020/21)", lpgMT: 477752 },
    { fy: "2078/79 (2021/22)", lpgMT: 536028 }
  ],
  annualOfficialSourceId: "noc-import",
  annualOfficialNote: "NOC's public import/sales table has not been updated past FY 2078/79 (2021/22) as of the last retrieval; it does not cover the 2026 shortage period."
};

// Full LPG retail price series, parsed directly from NOC's own official
// price-history table (raw HTML, re-verified 12 Sep 2026 — same figures
// across all three price zones, since LPG is priced uniformly nationwide
// unlike petrol/diesel). On 1 Jul 2026 NOC was distributing half-size
// 7.1 kg cylinders at a pro-rated price (NPR 1,030 = exactly half of
// NPR 2,060); `equivNpr` normalises that point to its full 14.2 kg
// equivalent so the trend line reads continuously — the raw price is
// kept in `npr` for the tooltip/label.
const LPG_PRICE_HISTORY = [
  { date: "2026-04-10", npr: 2010, equivNpr: 2010 },
  { date: "2026-04-16", npr: 2010, equivNpr: 2010 },
  { date: "2026-05-02", npr: 2160, equivNpr: 2160 },
  { date: "2026-06-01", npr: 2160, equivNpr: 2160 },
  { date: "2026-06-16", npr: 2160, equivNpr: 2160 },
  { date: "2026-07-01", npr: 1030, equivNpr: 2060, halfCylinder: true },
  { date: "2026-07-17", npr: 2060, equivNpr: 2060 },
  { date: "2026-08-03", npr: 2060, equivNpr: 2060 },
  { date: "2026-08-17", npr: 2060, equivNpr: 2060 },
  { date: "2026-09-02", npr: 2060, equivNpr: 2060 }
];
const LPG_PRICE_HISTORY_SOURCE_ID = "noc-lpg";

// ---- Notices ---------------------------------------------------------------
// cat: quota | price | supply | political | enforce

const NOTICES = [
  {
    cat: "political", date: "2026-09-10",
    title: "Industry Minister Gauri Kumari Yadav resigns amid gas-shortage controversy",
    body: "Yadav resigned a day after telling the Industry Committee that if all 58 gas companies sent 3,000 cylinders each to Kathmandu daily the crisis would not exist — remarks the industry called an unfair accusation of hoarding. She is the third minister to resign from PM Balendra Shah's cabinet, formed in late March 2026.",
    sourceIds: ["ok-resign", "tribune-resign"]
  },
  {
    cat: "price", date: "2026-09-10",
    title: "Reported transport surcharge pushes cylinder price to NPR 2,165.38",
    body: "Media report a roughly NPR 105 haulage surcharge layered on top of the NPR 2,060 official price after tankers were forced onto longer alternate routes. NOC's own published price list still showed NPR 2,060 as of its 2 Sep update.",
    sourceIds: ["kp-0910", "noc-lpg"]
  },
  {
    cat: "supply", date: "2026-09-06",
    title: "87,877 cylinders reached Kathmandu via alternative routes in four days",
    body: "18 companies rerouted supply via the Tribhuvan Rajpath and Kanti Lokpath from bottling plants in Bara, Parsa, Chitwan, Dhanusha and Nawalparasi after the Krishnabhir collapse cut the direct Prithvi Highway route.",
    sourceIds: ["ok-87k", "peoplesreview-87k", "radio-88k"]
  },
  {
    cat: "quota", date: "2026-09-02",
    title: "NOC prioritises household cylinders, restricts commercial sales",
    body: "With tankers unable to reach the Valley, hotels, restaurants and canteens were temporarily unable to buy LPG while household demand was prioritised. NOC disputed characterising this as a formal ban.",
    sourceIds: ["ok-rules", "bajarko-commercial"]
  },
  {
    cat: "supply", date: "2026-08-30",
    title: "Krishnabhir section of the Prithvi Highway collapses",
    body: "The Trishuli River eroded a stretch of the Kathmandu–Tarai highway at Krishnabhir, Dhading, following the 26 August Bhotekoshi-corridor flood, stranding fuel tankers and LPG bullet trucks.",
    sourceIds: ["kp-0903", "ok-flood"]
  },
  {
    cat: "quota", date: "2026-08-15",
    title: "Citizenship or national ID made mandatory to buy a household cylinder",
    body: "NOC required buyers to show a citizenship certificate or National ID at the point of sale in Kathmandu Valley to curb multiple purchases and hoarding. The rule drew public and political backlash within days and NOC signalled it could be reviewed.",
    sourceIds: ["kpost-idback"]
  },
  {
    cat: "supply", date: "2026-08-15",
    title: "Emergency multi-brand cylinder exchange opened at five Kathmandu locations",
    body: "Consumers were allowed to exchange an empty cylinder of any brand for a full one at designated centres, 10am–6pm, arranged by NOC with the Kathmandu District Administration Office.",
    sourceIds: ["ok-id"]
  },
  {
    cat: "supply", date: "2026-08-13",
    title: "NOC raises LPG imports from India via the Nepalgunj corridor",
    body: "4,980 tonnes were imported in Shrawan versus 3,636 tonnes in Ashadh — 277 tankers carrying an estimated 351,790 cylinders — easing shortages reported in Banke, Bardiya, Dang and parts of Karnali Province.",
    sourceIds: ["spotlight-imports", "rising-imports"]
  },
  {
    cat: "price", date: "2026-07-15",
    title: "Full 14.2 kg cylinders return; price held at NPR 2,060",
    body: "NOC ended the temporary half-filled (7.1 kg) cylinder scheme introduced in February and resumed full-size distribution nationwide at the existing price.",
    sourceIds: ["myrepublica-full"]
  },
  {
    cat: "price", date: "2026-07-01",
    title: "NOC cuts LPG price by NPR 100 per cylinder",
    body: "The 14.2 kg cylinder price was reduced from NPR 2,160 to NPR 2,060.",
    sourceIds: ["radio-price-cut"]
  },
  {
    cat: "supply", date: "2026-02-04",
    title: "Refinery maintenance and transport delays trigger early-2026 Valley shortage",
    body: "Import pressure tied to West Asia conflict escalation plus refinery maintenance schedules prompted NOC to begin selling half-filled 7.1 kg cylinders to stretch limited stock across more households.",
    sourceIds: ["kp-0204"]
  }
];

// ---- Timeline (chronological) ---------------------------------------------

const TIMELINE = [
  { date: "Feb 2026", hot: false, title: "Import pressure builds",
    body: "West Asia conflict escalation and scheduled refinery maintenance begin squeezing LPG import volumes into Nepal.", sourceIds: ["kp-0204"] },
  { date: "20 Feb 2026", hot: false, title: "Half-filled cylinder sales begin",
    body: "NOC starts selling 7.1 kg half-cylinders to stretch limited stock across more households during the early-year shortage.", sourceIds: ["kp-0204"] },
  { date: "1 Jul 2026", hot: false, title: "Price cut to NPR 2,060",
    body: "The 14.2 kg cylinder price is reduced by NPR 100 as supply conditions ease mid-year.", sourceIds: ["radio-price-cut"] },
  { date: "15 Jul 2026", hot: false, title: "Full-size cylinders return",
    body: "NOC ends the half-cylinder scheme and resumes full 14.2 kg distribution nationwide.", sourceIds: ["myrepublica-full"] },
  { date: "13 Aug 2026", hot: false, title: "Import boost eases western Nepal shortage",
    body: "A surge in imports through the Nepalgunj corridor (4,980 t in Shrawan) relieves pressure in Banke, Bardiya, Dang and parts of Karnali.", sourceIds: ["spotlight-imports"] },
  { date: "15 Aug 2026", hot: true, title: "ID requirement introduced, then contested",
    body: "Kathmandu Valley buyers must show ID to purchase a cylinder; a parallel emergency multi-brand exchange opens at five sites. The ID rule draws immediate public backlash.", sourceIds: ["kpost-idback", "ok-id"] },
  { date: "26 Aug 2026", hot: true, title: "Bhotekoshi-corridor flood",
    body: "Heavy flooding damages road infrastructure along the Trishuli River corridor northwest of Kathmandu.", sourceIds: ["ok-flood"] },
  { date: "30 Aug 2026", hot: true, title: "Krishnabhir highway collapse cuts the main supply route",
    body: "River erosion destroys a section of the Prithvi Highway at Krishnabhir, Dhading, stranding fuel tankers and forcing a reroute via the Tribhuvan Highway.", sourceIds: ["kp-0903"] },
  { date: "2 Sep 2026", hot: true, title: "Commercial LPG sales restricted",
    body: "NOC prioritises household cylinders; hotels, restaurants and canteens are temporarily unable to buy gas through normal channels.", sourceIds: ["ok-rules", "bajarko-commercial"] },
  { date: "3–6 Sep 2026", hot: false, title: "87,877 cylinders rerouted into Kathmandu",
    body: "18 companies redirect bottled LPG from Bara, Parsa, Chitwan, Dhanusha and Nawalparasi via alternate highways.", sourceIds: ["ok-87k"] },
  { date: "10 Sep 2026", hot: true, title: "Minister resigns; reported prices near NPR 2,165",
    body: "Industry Minister Gauri Kumari Yadav resigns after a day of controversy over remarks blaming gas companies; media report transport-surcharge pricing pushing cylinders to roughly NPR 2,165, with street prices reported as high as NPR 2,500–3,000.", sourceIds: ["ok-resign", "kp-0910"] }
];

// ---- Provinces --------------------------------------------------------------
// Nepal has no published province-level shortage index. The "status" and
// "basis" fields below are this dashboard's own read of the specific,
// cited reporting and of the real bottling-plant count in each province
// (counted from the LPGNEPAL.ORG member list below) — not an official
// classification. Where no reporting was found either way, that is stated.

const PROVINCES = [
  { no: 1, key: "sudur", name: "Sudurpashchim", status: "watch",
    basis: "Only 2 of the 60 nationally listed LPG bottling plants are based in this province (Kailali). No shortage-specific reporting on this province surfaced in this round of research — flagged as thin capacity, not confirmed crisis.",
    sourceIds: ["lpgnepal"] },
  { no: 2, key: "karnali", name: "Karnali", status: "critical",
    basis: "Zero of the 60 nationally listed bottling plants are based in Karnali — the province has no local bottling capacity at all and depends entirely on haulage in. Nepalnews reported a deepening shortage in Simikot (Humla).",
    sourceIds: ["lpgnepal", "nepalnews-simikot"] },
  { no: 3, key: "lumbini", name: "Lumbini", status: "easing",
    basis: "8 bottling plants, including Bheri Gas Industry in Nepalgunj (540 t storage, up to 9,000 cylinders/day). A Shrawan import surge via the Nepalgunj corridor was reported to have eased shortages in Banke, Bardiya and Dang.",
    sourceIds: ["lpgnepal", "spotlight-imports", "rising-imports"] },
  { no: 4, key: "gandaki", name: "Gandaki", status: "watch",
    basis: "7 bottling plants (Kaski and Nawalparasi East). Earlier 2026 reporting noted high tourism-driven commercial demand pressuring household quotas; no September-specific crisis report was found for this province in this research round.",
    sourceIds: ["lpgnepal"] },
  { no: 5, key: "bagmati", name: "Bagmati", status: "critical",
    basis: "24 bottling plants — the most of any province — yet this is the epicentre of the crisis: Kathmandu Valley demand (~40,000 cylinders/day) far exceeds what the Krishnabhir-blocked route can deliver. Site of the ID-card rule, the commercial-sale restriction and the minister's resignation.",
    sourceIds: ["lpgnepal", "kp-0906", "kp-0910", "ok-resign"] },
  { no: 6, key: "madhesh", name: "Madhesh", status: "regular",
    basis: "8 bottling plants (Parsa, Bara, Dhanusha). Plants here (Bara, Parsa, Dhanusha) are among those actively supplying relief cylinders to Kathmandu during the crisis; no shortage reporting was found for Madhesh itself.",
    sourceIds: ["lpgnepal", "ok-87k"] },
  { no: 7, key: "koshi", name: "Koshi", status: "regular",
    basis: "11 bottling plants — the second-highest count nationally. No shortage reporting for this province surfaced in this research round.",
    sourceIds: ["lpgnepal"] }
];

const STATUS_META = {
  critical: { color: "#DC143C", ne: "गम्भीर अभाव", en: "Critical" },
  watch: { color: "#C86A00", ne: "सतर्कता", en: "Watch" },
  regular: { color: "#1F7A4D", ne: "नियमित", en: "No adverse reports" },
  easing: { color: "#0B6E99", ne: "सुध्रँदै", en: "Easing" }
};

// ---- Bottling plants (real, from lpgnepal.org/members) --------------------
// province keys match PROVINCES[].key

const BOTTLING_PLANTS = [
  { name: "Ambar Gas Udyog", district: "Parsa", province: "madhesh" },
  { name: "Baba Gas Udyog", district: "Bharatpur, Chitwan", province: "bagmati" },
  { name: "Bhanu Gas Udyog", district: "Kurintar, Chitwan", province: "bagmati" },
  { name: "Bheri Gas Udyog", district: "Nepalgunj, Banke", province: "lumbini" },
  { name: "Chandeshwori Gas Udyog", district: "Banepa, Kavre", province: "bagmati" },
  { name: "Everest Gas Udyog", district: "Chobhar, Kathmandu", province: "bagmati" },
  { name: "Gauri Shankar Gas Udyog", district: "Sanga, Kavre", province: "bagmati" },
  { name: "Gita Gas Udyog", district: "Gajuri, Dhading", province: "bagmati" },
  { name: "Himalayan Petro Chemicals", district: "Naubise, Dhading", province: "bagmati" },
  { name: "Griha Laxmi Gas Udyog", district: "Gagangauda, Kaski", province: "gandaki" },
  { name: "Jagadamba Gas Udyog", district: "Prasouni, Bara", province: "madhesh" },
  { name: "Janaki Gas Udyog", district: "Gaidakot, Nawalparasi", province: "gandaki" },
  { name: "Kamakhya Gas Udyog", district: "Sunsari", province: "koshi" },
  { name: "Kankai Gas Udyog", district: "Gauradaha, Jhapa", province: "koshi" },
  { name: "Koshi Gas Udyog", district: "Hattimuda, Morang", province: "koshi" },
  { name: "Leo Gas Udyog", district: "Bahuari, Bara", province: "madhesh" },
  { name: "Lumbini Gas Udyog", district: "Gaidakot, Nawalparasi", province: "gandaki" },
  { name: "Manakamana Gas Udyog", district: "Nepalgunj, Banke", province: "lumbini" },
  { name: "Manoj Gas Udyog", district: "Parwanipur, Parsa", province: "madhesh" },
  { name: "Maruti Gas Udyog", district: "Sonapur, Sunsari", province: "koshi" },
  { name: "Mechi Gas Udyog", district: "Duwagadhi, Jhapa", province: "koshi" },
  { name: "Namaste Gas Udyog", district: "Baireni, Dhading", province: "bagmati" },
  { name: "Narayani Gas Udyog", district: "Khairhani, Chitwan", province: "bagmati" },
  { name: "Nepal Gas Udyog (Narayani)", district: "Simara, Bara", province: "madhesh" },
  { name: "Nepal Gas Udyog", district: "Balaju, Kathmandu", province: "bagmati" },
  { name: "Nobel Gas Udyog", district: "Janakpur, Dhanusha", province: "madhesh" },
  { name: "Om Gas Udyog", district: "Bhumisthan, Dhading", province: "bagmati" },
  { name: "Pancha Maha Laxmi", district: "Gangoliya, Rupandehi", province: "lumbini" },
  { name: "Parajuli and Brothers", district: "Bhadrapur, Jhapa", province: "koshi" },
  { name: "Prima Gas Udyog", district: "Pakali, Sunsari", province: "koshi" },
  { name: "Rajdhani Gas Udyog", district: "Mukundapur, Nawalparasi", province: "gandaki" },
  { name: "Rapti Gas", district: "Satbariya, Dang", province: "lumbini" },
  { name: "Rijal ko Bhansa Ghar", district: "Hattimuda, Morang", province: "koshi" },
  { name: "Royal Multilook Concern", district: "Malakheti, Kailali", province: "sudur" },
  { name: "Sagarmatha Gas Udyog", district: "Banepa, Kavre", province: "bagmati" },
  { name: "Sahara Gas", district: "Basamadi, Makwanpur", province: "bagmati" },
  { name: "Sai Baba Gas Udyog", district: "Baireni, Chitwan", province: "bagmati" },
  { name: "Shakti Gas Udyog", district: "Gagangauda, Kaski", province: "gandaki" },
  { name: "Shree Gas Udyog", district: "Dharke, Dhading", province: "bagmati" },
  { name: "Shree Krishna Gas Udyog", district: "Benighat, Dhading", province: "bagmati" },
  { name: "Shree Ram Gas", district: "Simle, Dhading", province: "bagmati" },
  { name: "Shree SatyaNarayan Gas Udyog", district: "Benighat-2, Dhading", province: "bagmati" },
  { name: "Siddhartha Gas Udyog", district: "Madhavliya, Rupandehi", province: "lumbini" },
  { name: "Sugam Gas", district: "Bhasi, Sunsari", province: "koshi" },
  { name: "Super Gas Udyog", district: "Birgunj, Parsa", province: "madhesh" },
  { name: "Trishul Gas Udyog", district: "Thute Pipal, Rupandehi", province: "lumbini" },
  { name: "Surya Gas Udyog", district: "Banepa, Kavre", province: "bagmati" },
  { name: "Triveni Gas", district: "Majhimtar, Dhading", province: "bagmati" },
  { name: "Ugrachandi Gas Udyog", district: "Banepa, Kavre", province: "bagmati" },
  { name: "Aarati Gas Udhyog", district: "Sukrauli, Nawalparasi", province: "lumbini" },
  { name: "Kabsons Industries", district: "Benighat, Dhading", province: "bagmati" },
  { name: "Butwal Gas", district: "Hati Fharsatikar, Rupandehi", province: "lumbini" },
  { name: "Gas One Nepal", district: "Piluwa, Bara", province: "madhesh" },
  { name: "Grihalaxmi Gas Company", district: "Gagangauda, Kaski", province: "gandaki" },
  { name: "Metro Kathmandu Gas Industries", district: "Juge Khola, Dhading", province: "bagmati" },
  { name: "Nepal Gas Udhyog (Gandaki)", district: "Khairahani, Chitwan", province: "bagmati" },
  { name: "Pathibhara Gas Udyog", district: "Birtamod, Jhapa", province: "koshi" },
  { name: "Siddhanath Gas Udhyog", district: "Pragatinagar, Nawalparasi", province: "gandaki" },
  { name: "Sugam Gas Udhyog (Branch)", district: "Bhasi, Sunsari", province: "koshi" },
  { name: "Saipal Gas", district: "Godawari, Kailali", province: "sudur" }
];

const BOTTLING_PLANTS_SOURCE_ID = "lpgnepal";

// ---- Petrol & diesel ---------------------------------------------------
// Unlike LPG (bottled by 60 private companies), NOC imports and sells
// petrol/diesel itself through its own depots. Figures below are parsed
// directly from NOC's own live price pages (raw HTML, re-verified
// 12 Sep 2026) — not summarised by an intermediate tool.

// NOC's three current pricing zones, each covering a cluster of named
// depot towns. Prices are per litre, inclusive of VAT, "within 15km of
// the depot only" per NOC's own wording.
const NOC_PRICE_ZONES = [
  { key: "terai-east", towns: ["Charali", "Biratnagar", "Mahendranagar", "Birgunj", "Amlekhgunj", "Bhalwari", "Nepalgunj", "Dhangadi"] },
  { key: "midwest", towns: ["Surkhet", "Dang"] },
  { key: "hills", towns: ["Kathmandu", "Pokhara", "Dipayal"] }
];

const PETROL = {
  current: [
    { zone: "terai-east", nprPerLitre: 197.5 },
    { zone: "midwest", nprPerLitre: 199.0 },
    { zone: "hills", nprPerLitre: 200.0 }
  ],
  asOf: "2026-09-02",
  history: {
    "terai-east": [
      { date: "2026-09-02", npr: 197.5 }, { date: "2026-08-17", npr: 197.5 }, { date: "2026-08-03", npr: 197.5 },
      { date: "2026-07-17", npr: 194.5 }, { date: "2026-07-01", npr: 194.5 }, { date: "2026-06-16", npr: 214.5 },
      { date: "2026-06-01", npr: 214.5 }, { date: "2026-05-02", npr: 214.5 }
    ],
    "hills": [
      { date: "2026-09-02", npr: 200.0 }, { date: "2026-08-17", npr: 200.0 }, { date: "2026-08-03", npr: 200.0 },
      { date: "2026-07-17", npr: 197.0 }, { date: "2026-07-01", npr: 197.0 }, { date: "2026-06-16", npr: 217.0 },
      { date: "2026-06-01", npr: 217.0 }, { date: "2026-05-02", npr: 217.0 }
    ]
  },
  sourceId: "noc-petrol"
};

const DIESEL = {
  current: [
    { zone: "terai-east", nprPerLitre: 197.5 },
    { zone: "midwest", nprPerLitre: 199.0 },
    { zone: "hills", nprPerLitre: 200.0 }
  ],
  asOf: "2026-09-02",
  history: {
    "terai-east": [
      { date: "2026-09-02", npr: 197.5 }, { date: "2026-08-17", npr: 197.5 }, { date: "2026-08-03", npr: 197.5 },
      { date: "2026-07-17", npr: 192.5 }, { date: "2026-07-01", npr: 192.5 }, { date: "2026-06-16", npr: 222.5 },
      { date: "2026-06-01", npr: 222.5 }, { date: "2026-05-02", npr: 222.5 }
    ],
    "hills": [
      { date: "2026-09-02", npr: 200.0 }, { date: "2026-08-17", npr: 200.0 }, { date: "2026-08-03", npr: 200.0 },
      { date: "2026-07-17", npr: 195.0 }, { date: "2026-07-01", npr: 195.0 }, { date: "2026-06-16", npr: 225.0 },
      { date: "2026-06-01", npr: 225.0 }, { date: "2026-05-02", npr: 225.0 }
    ]
  },
  sourceId: "noc-diesel"
};

// NOC's own fuel depots/terminals — real facilities, unlike the private
// LPG bottling-plant network. Province mapping is this dashboard's own
// (NOC's price-zone list does not state province).
const NOC_DEPOTS = [
  { name: "Amlekhgunj", district: "Bara", province: "madhesh", note: "Nepal's main cross-border pipeline receiving terminal." },
  { name: "Birgunj", district: "Parsa", province: "madhesh" },
  { name: "Bhalwari", district: "Butwal, Rupandehi", province: "lumbini" },
  { name: "Nepalgunj", district: "Banke", province: "lumbini" },
  { name: "Dang", district: "Dang", province: "lumbini" },
  { name: "Charali", district: "Jhapa", province: "koshi" },
  { name: "Biratnagar", district: "Morang", province: "koshi" },
  { name: "Surkhet", district: "Surkhet", province: "karnali" },
  { name: "Thankot / Kathmandu", district: "Kathmandu", province: "bagmati" },
  { name: "Pokhara", district: "Kaski", province: "gandaki" },
  { name: "Dhangadi", district: "Kailali", province: "sudur" },
  { name: "Mahendranagar", district: "Kanchanpur", province: "sudur" },
  { name: "Dipayal", district: "Doti", province: "sudur" }
];
const NOC_DEPOTS_SOURCE_ID = "noc-petrol";

const FUEL_NOTES = {
  petrol: {
    en: "No petrol-shortage-specific reporting surfaced in this research round. The Krishnabhir highway blockage (30 Aug 2026) forced Nepal Oil Corporation to reroute petroleum deliveries generally via the Tribhuvan Highway, alongside LPG — but coverage focused on LPG and aviation fuel (120,000 L delivered for flood-relief helicopter operations), not on petrol volumes specifically.",
    sourceIds: ["ok-reroute"]
  },
  diesel: {
    en: "No diesel-shortage-specific reporting surfaced in this research round. As with petrol, deliveries share the same rerouted supply chain as LPG after the Krishnabhir blockage, but no diesel-specific volume or price disruption was reported in the sources checked.",
    sourceIds: ["ok-reroute"]
  }
};
