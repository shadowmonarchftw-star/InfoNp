/* Nepal LPG Supply Dashboard — vanilla JS app (no framework, no build step). */
(function () {
  "use strict";

  const NE_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];

  // Sidebar brand mark: an LPG cylinder (crimson) with a fuel droplet
  // (navy, for petrol/diesel) overlapping its base — one icon standing
  // in for all three fuels this dashboard covers.
  const BRAND_ICON = `
    <svg viewBox="0 0 30 34" width="26" height="30" role="img" aria-label="Fuel Info Nepal">
      <rect x="12" y="0" width="6" height="5" rx="1.5" fill="#DC143C"/>
      <rect x="8" y="5" width="14" height="8" rx="3" fill="#DC143C"/>
      <rect x="4" y="12" width="22" height="20" rx="7" fill="#DC143C"/>
      <path d="M22 20 C26 24.5 28 27 28 29.5 A5 5 0 1 1 18 29.5 C18 27 20 24.5 22 20 Z"
            fill="#002B72" stroke="#fff" stroke-width="1.4"/>
    </svg>`;

  const VIEWS_ALL = {
    overview: { ne: "सारांश", en: "Overview" },
    notices: { ne: "आधिकारिक सूचना", en: "Official notices" },
    provinces: { ne: "प्रदेशगत अवस्था", en: "Provinces" },
    depots: { ne: "बोतलिङ प्लान्ट", en: "Bottling plants" },
    depotsFuel: { ne: "डिपो र मूल्य क्षेत्र", en: "Depots & price zones" },
    timeline: { ne: "घटनाक्रम", en: "Timeline" },
    report: { ne: "समस्या सुनाउनुहोस्", en: "Report an issue" },
    sources: { ne: "स्रोत र विधि", en: "Sources & method" }
  };

  // LPG has the full feature set (this is where the researched crisis data
  // lives); petrol/diesel currently only have real price + depot data, so
  // only those tabs are shown — no invented notices/timeline for them.
  function viewsForFuel(fuel) {
    if (fuel === "lpg") {
      return [
        { id: "overview", ...VIEWS_ALL.overview },
        { id: "notices", ...VIEWS_ALL.notices },
        { id: "provinces", ...VIEWS_ALL.provinces },
        { id: "depots", ...VIEWS_ALL.depots },
        { id: "timeline", ...VIEWS_ALL.timeline },
        { id: "sources", ...VIEWS_ALL.sources }
      ];
    }
    return [
      { id: "overview", ...VIEWS_ALL.overview },
      { id: "depots", ...VIEWS_ALL.depotsFuel },
      { id: "sources", ...VIEWS_ALL.sources }
    ];
  }

  const STR = {
    ne: {
      siteName: "फ्युल इन्फो नेपाल",
      fuelLabel: "इन्धन", viewLabel: "खण्ड",
      sidebarFoot: "स्वतन्त्र सूचना पोर्टल। सरकारी निकायको आधिकारिक वेबसाइट होइन। सबै तथ्यांक उद्धृत स्रोतबाट लिइएको हो।",
      updatedLabel: "NOC मूल्य जाँच",
      visitorsLabel: "आगन्तुक",
      menuOpen: "मेनु", menuClose: "बन्द",
      staleBanner: "NOC मूल्य ३६ घण्टाभन्दा पुरानो जाँच हो — दैनिक GitHub Action चलेको छैन वा असफल भएको हुनसक्छ।",
      viewAll: "सबै हेर्नुहोस्", readSource: "मूल स्रोत",
      overviewTitle: "एलपी ग्यास आपूर्ति सारांश", overviewSub: "आधिकारिक र समाचार स्रोतबाट संकलित — हरेक अंकको उद्धरण तल छ",
      noticesTitle: "आधिकारिक सूचना र घटनाक्रम", noticesSub: "श्रेणी अनुसार छान्नुहोस्",
      provincesTitle: "प्रदेशगत मूल्यांकन", provincesSub: "यो ड्यासबोर्डको आफ्नै विश्लेषण हो, सरकारी वर्गीकरण होइन",
      depotsTitle: "दर्ता बोतलिङ प्लान्ट (राष्ट्रिय सूची)", depotsSub: "Nepal L.P. Gas Industry Association को सदस्य सूचीबाट",
      timelineTitle: "अभावको घटनाक्रम", timelineSub: "फेब्रुअरी–सेप्टेम्बर २०२६, मुख्य स्रोत सहित",
      reportTitle: "तपाईंको स्थानको अवस्था सुनाउनुहोस्", reportSub: "यो ब्राउजरमा मात्र सुरक्षित हुन्छ",
      sourcesTitle: "स्रोत र विधि", sourcesSub: "यस ड्यासबोर्डमा प्रयोग भएका सबै स्रोत",
      chartTitle: "मासिक एलपी ग्यास आयात", chartSub: "मेट्रिक टन — नेपाल आयल निगमलाई उद्धृत गर्ने समाचार प्रतिवेदनबाट",
      legendCurrentYear: "यो वर्ष", legendPriorYear: "गत वर्ष (उही महिना)",
      coverTitle: "उपत्यका माग परिपूर्ति, ३–६ सेप्टेम्बर २०२६", coverSub: "त्यस बेलाको वैकल्पिक मार्ग ÷ दैनिक माग — जीवित सूचक होइन",
      coverNote: "ऐतिहासिक घटना: ३–६ सेप्टेम्बर २०२६ मा ल्याइएको ८७,८७७ सिलिन्डर ÷ ४ दिन ÷ ४०,००० सिलिन्डर दैनिक माग। यो आधिकारिक सूचक होइन र त्यस चार दिनपछि लागू हुँदैन।",
      provTitle: "प्रदेशगत अवस्था (संक्षिप्त)", latestTitle: "पछिल्ला सूचना",
      selectedLabel: "छानिएको प्रदेश", provDisclaimer: "नेपाल सरकारले प्रदेशगत अभाव सूचकांक प्रकाशित गर्दैन। यो मूल्यांकन ड्यासबोर्डले उद्धृत प्रतिवेदन र बोतलिङ प्लान्ट गणनाबाट बनाएको हो — आधिकारिक वर्गीकरण होइन।",
      searchPlaceholder: "प्लान्ट, जिल्ला वा प्रदेश खोज्नुहोस्…",
      thName: "प्लान्ट", thDistrict: "जिल्ला", thProvince: "प्रदेश",
      fieldLocation: "स्थान", fieldIssue: "समस्याको किसिम", fieldDetail: "विवरण",
      submit: "यो ब्राउजरमा सुरक्षित गर्नुहोस्",
      reportFootnote: "यो रिपोर्ट कतै पठाइँदैन र कुनै अधिकारीले जाँच्दैन — यो केवल तपाईंको ब्राउजरमा (localStorage) सुरक्षित हुन्छ ताकि तपाईं आफूले लेखेको हेर्न सक्नुहुन्छ। सार्वजनिक गुनासो दर्ता गर्न आपूर्ति व्यवस्थापन विभाग वा नेपाल आयल निगमलाई सम्पर्क गर्नुहोस्।",
      thanksTitle: "तपाईंको ब्राउजरमा सुरक्षित भयो",
      savedReports: "यो ब्राउजरमा सुरक्षित रिपोर्टहरू",
      clearReports: "सबै मेटाउनुहोस्",
      noReports: "अहिलेसम्म कुनै रिपोर्ट सुरक्षित गरिएको छैन।",
      footerNote: "स्वतन्त्र सूचना पोर्टल · मूल्य नेपाल आयल निगमबाट दैनिक जाँच",
      enOnly: "यो सामग्री हाल अंग्रेजी स्रोतबाट सिधै लिइएको छ — अनुवाद हुँदा गल्ती हुनसक्ने भएकाले मूल अंग्रेजी नै राखिएको छ।",
      dataGapLabel: "आधार", plantsInProvince: "प्लान्ट संख्या",
      officialPrice: "आधिकारिक मूल्य (१४.२ के.जी.)", marketPrice: "बजार मूल्य (प्रतिवेदित)",
      dailyDemand: "उपत्यका दैनिक माग", totalPlants: "राष्ट्रिय बोतलिङ प्लान्ट",
      asOf: "मिति", methodBadge: "गणना विधि"
    },
    en: {
      siteName: "Fuel Info Nepal",
      fuelLabel: "Fuel", viewLabel: "Sections",
      sidebarFoot: "Independent information portal. Not an official government website. Every figure is cited to a source below.",
      updatedLabel: "NOC prices checked",
      visitorsLabel: "Visitors",
      menuOpen: "Menu", menuClose: "Close",
      staleBanner: "NOC prices were last checked more than 36 hours ago — the daily GitHub Action may have missed a run.",
      viewAll: "View all", readSource: "Source",
      overviewTitle: "LP gas supply overview", overviewSub: "Compiled from official and news sources — every figure is cited below",
      noticesTitle: "Official notices & developments", noticesSub: "Filter by category",
      provincesTitle: "Province-level assessment", provincesSub: "This dashboard's own analysis — not an official government classification",
      depotsTitle: "Registered bottling plants (national list)", depotsSub: "From the Nepal L.P. Gas Industry Association member list",
      timelineTitle: "How the shortage unfolded", timelineSub: "February–September 2026, with primary sources",
      reportTitle: "Tell us what it looks like where you are", reportSub: "Saved to this browser only",
      sourcesTitle: "Sources & method", sourcesSub: "Every source used to build this dashboard",
      chartTitle: "Monthly LPG imports", chartSub: "Metric tonnes — from news reporting citing Nepal Oil Corporation",
      legendCurrentYear: "This year", legendPriorYear: "Prior year (same month)",
      coverTitle: "Valley demand coverage, 3–6 Sep 2026", coverSub: "That week’s alternate-route relief ÷ daily demand — not a live metric",
      coverNote: "Historical episode: 87,877 cylinders delivered 3–6 Sep 2026 ÷ 4 days ÷ 40,000 cylinders/day demand. Not an official index, and it does not apply after those four days.",
      provTitle: "Provinces at a glance", latestTitle: "Latest notices",
      selectedLabel: "Selected province", provDisclaimer: "The Nepal government does not publish a province-level shortage index. This assessment was built by the dashboard from cited reporting and a real count of bottling plants per province — it is not an official classification.",
      searchPlaceholder: "Search plant, district or province…",
      thName: "Plant", thDistrict: "District", thProvince: "Province",
      fieldLocation: "Location", fieldIssue: "Type of issue", fieldDetail: "Details",
      submit: "Save to this browser",
      reportFootnote: "This report is not sent anywhere and is not reviewed by any authority — it is saved only in your browser's local storage so you can see what you wrote. To file a real complaint, contact the Department of Supply Management or Nepal Oil Corporation directly.",
      thanksTitle: "Saved to this browser",
      savedReports: "Reports saved in this browser",
      clearReports: "Clear all",
      noReports: "No reports saved yet.",
      footerNote: "Independent information portal · prices checked daily against Nepal Oil Corporation",
      enOnly: "",
      dataGapLabel: "Basis", plantsInProvince: "Bottling plants",
      officialPrice: "Official price (14.2 kg)", marketPrice: "Reported market price",
      dailyDemand: "Valley daily demand", totalPlants: "Bottling plants nationwide",
      asOf: "As of", methodBadge: "Method"
    }
  };

  const CAT_LABELS = {
    all: { ne: "सबै", en: "All" },
    quota: { ne: "कोटा नियम", en: "Rationing" },
    price: { ne: "मूल्य", en: "Price" },
    supply: { ne: "आपूर्ति", en: "Supply" },
    political: { ne: "राजनीतिक", en: "Political" },
    enforce: { ne: "अनुगमन", en: "Enforcement" }
  };
  const CAT_COLOR = { quota: "#DC143C", price: "#002B72", political: "#6B2D8C", enforce: "#3A4254", supply: "#1F7A4D" };

  const state = {
    lang: "en",
    fuel: "lpg",
    view: "overview",
    cat: "all",
    prov: "bagmati",
    query: "",
    navOpen: false,
    visitors: null
  };

  const VISITOR_KEY = "nepal-fuel-price.success-maharjan.com.np_visitors";
  const VISITOR_MARK = "infonp-visitor-recorded";

  function loadVisitors() {
    let recorded = false;
    try { recorded = localStorage.getItem(VISITOR_MARK) === "1"; }
    catch (e) { recorded = false; }
    const op = recorded ? "get" : "hit";
    fetch("https://countapi.mileshilliard.com/api/v1/" + op + "/" + encodeURIComponent(VISITOR_KEY))
      .then((res) => res.ok ? res.json() : Promise.reject(new Error("count")))
      .then((data) => {
        const n = Number(data.value);
        if (!Number.isFinite(n) || n < 0) return;
        if (!recorded) {
          try { localStorage.setItem(VISITOR_MARK, "1"); } catch (e) { /* private mode */ }
        }
        state.visitors = n;
        render();
      })
      .catch(() => { /* leave the count blank rather than show a made-up number */ });
  }

  function lang() { return state.lang; }
  function t() { return STR[lang()]; }
  function loc(entry, field) {
    if (!entry) return "";
    if (lang() === "ne" && entry[field + "Ne"]) return entry[field + "Ne"];
    return entry[field] || "";
  }
  function langText(entry) {
    if (!entry) return "";
    if (typeof entry === "string") return entry;
    return lang() === "ne" && entry.ne ? entry.ne : (entry.en || "");
  }

  function num(n) {
    const s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return lang() === "ne" ? s.replace(/\d/g, (d) => NE_DIGITS[+d]) : s;
  }
  function npr(n) { return (lang() === "ne" ? "रु " : "NPR ") + num(n); }

  function fmtDay(iso) {
    if (!iso) return "";
    const d = iso.slice(0, 10);
    const monthsEn = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const monthsNe = ["जनवरी","फेब्रुअरी","मार्च","अप्रिल","मे","जुन","जुलाई","अगस्ट","सेप्टेम्बर","अक्टोबर","नोभेम्बर","डिसेम्बर"];
    const [y, m, day] = d.split("-").map(Number);
    if (!y || !m) return d;
    return lang() === "ne"
      ? `${num(day)} ${monthsNe[m - 1]} ${num(y)}`
      : `${day} ${monthsEn[m - 1]} ${y}`;
  }

  function hoursSinceCheck() {
    const raw = (typeof META !== "undefined" && META.lastCheckedAt) || "";
    const t0 = Date.parse(raw);
    if (!t0) return 999;
    return (Date.now() - t0) / 36e5;
  }
  function isStale() { return hoursSinceCheck() > 36; }

  function hashFromState() {
    return `#/${state.lang}/${state.fuel}/${state.view}`;
  }
  function writeHash() {
    const h = hashFromState();
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  function applyHash() {
    const raw = (location.hash || "").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    let i = 0;
    if (parts[0] === "en" || parts[0] === "ne") { state.lang = parts[0]; i = 1; }
    if (parts[i] === "lpg" || parts[i] === "petrol" || parts[i] === "diesel") {
      state.fuel = parts[i];
      i += 1;
    }
    const allowed = viewsForFuel(state.fuel).map((v) => v.id);
    if (parts[i] && allowed.includes(parts[i])) state.view = parts[i];
    else if (!allowed.includes(state.view)) state.view = "overview";
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function citeLine(sourceIds) {
    const ids = Array.isArray(sourceIds) ? sourceIds : [sourceIds];
    const links = ids.map((id) => {
      const s = src(id);
      if (!s) return "";
      return `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.org)}${s.date ? " · " + s.date : ""}</a>`;
    }).filter(Boolean).join(" · ");
    return `<div class="src-list">${links}</div>`;
  }

  function enOnlyBadge() {
    return lang() === "ne" ? `<div class="en-only-badge">${esc(t().enOnly)}</div>` : "";
  }

  // ---------------------------------------------------------------------
  // Sidebar / topbar
  // ---------------------------------------------------------------------

  const FUEL_DEFS = [
    { id: "lpg", ne: "एलपी ग्यास", en: "LP gas" },
    { id: "petrol", ne: "पेट्रोल", en: "Petrol (MS)" },
    { id: "diesel", ne: "डिजेल", en: "Diesel (HSD)" }
  ];

  function renderSidebar() {
    const s = t();
    const views = viewsForFuel(state.fuel);
    const counts = {
      notices: NOTICES.length, provinces: PROVINCES.length,
      depots: state.fuel === "lpg" ? BOTTLING_PLANTS.length : NOC_DEPOTS.length,
      timeline: TIMELINE.length, sources: SOURCES.length
    };
    return `
    <div class="nav-backdrop" data-action="closeNav"></div>
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">${BRAND_ICON}</div>
        <div class="brand-name">${esc(s.siteName)}</div>
        <button class="sidebar-close" data-action="closeNav" aria-label="${esc(s.menuClose)}">×</button>
      </div>
      <div>
        <div class="side-label">${esc(s.fuelLabel)}</div>
        <div class="side-group">
          ${FUEL_DEFS.map((f) => {
            const on = state.fuel === f.id;
            return `<button class="fuel-btn live ${on ? "on" : ""}" data-action="setFuel" data-fuel="${f.id}">
              <span>${esc(f[lang()])}</span>
            </button>`;
          }).join("")}
        </div>
      </div>
      <div>
        <div class="side-label">${esc(s.viewLabel)}</div>
        <div class="side-group">
          ${views.map((v) => {
            const on = state.view === v.id;
            const c = counts[v.id];
            return `<button class="nav-btn ${on ? "active" : ""}" data-action="setView" data-view="${v.id}">
              <span class="nav-mark"></span>
              <span>${esc(v[lang()])}</span>
              ${c ? `<span class="nav-count">${num(c)}</span>` : ""}
            </button>`;
          }).join("")}
        </div>
      </div>
      <div class="sidebar-foot">${esc(s.sidebarFoot)}</div>
    </aside>`;
  }

  function currentViewMeta() {
    const s = t();
    const fuelName = FUEL_DEFS.find((f) => f.id === state.fuel)[lang()];
    if (state.fuel !== "lpg") {
      const titleMap = {
        overview: [
          lang() === "ne" ? `${fuelName} मूल्य सारांश` : `${fuelName} price overview`,
          lang() === "ne" ? "नेपाल आयल निगमको आधिकारिक मूल्य सूचीबाट, प्रत्यक्ष रूपमा प्रमाणित" : "From Nepal Oil Corporation's official price list, verified directly"
        ],
        depots: [
          lang() === "ne" ? "डिपो र मूल्य क्षेत्र" : "Depots & price zones",
          lang() === "ne" ? "नेपाल आयल निगमको आफ्नै डिपो सञ्जाल" : "Nepal Oil Corporation's own depot network"
        ],
        sources: [s.sourcesTitle, s.sourcesSub]
      };
      return titleMap[state.view] || [state.view, ""];
    }
    const titleMap = {
      overview: [s.overviewTitle, s.overviewSub], notices: [s.noticesTitle, s.noticesSub],
      provinces: [s.provincesTitle, s.provincesSub], depots: [s.depotsTitle, s.depotsSub],
      timeline: [s.timelineTitle, s.timelineSub],
      sources: [s.sourcesTitle, s.sourcesSub]
    };
    return titleMap[state.view] || [state.view, ""];
  }

  function renderTopbar() {
    const s = t();
    const [title, sub] = currentViewMeta();
    const st = FUEL_STATUS[state.fuel] || FUEL_STATUS.lpg;
    const checked = fmtDay(META.lastChecked);
    const visitors = state.visitors == null ? "" : `
          <div class="updated-label" style="margin-top:4px;">${esc(s.visitorsLabel)}</div>
          ${esc(num(state.visitors))}`;
    return `
    <header class="topbar">
      <button class="menu-btn" data-action="toggleNav" aria-label="${esc(s.menuOpen)}">
        <span></span><span></span><span></span>
      </button>
      <div>
        <div class="view-title">${esc(title)}</div>
        <div class="view-sub">${esc(sub)}</div>
      </div>
      <div class="topbar-right">
        <div class="status-pill" style="background:${st.color}14;color:${st.color};border:1px solid ${st.color}40;">
          <span class="status-dot" style="background:${st.color};"></span>${esc(st[lang()])}
        </div>
        <div class="updated">
          <div class="updated-label">${esc(s.updatedLabel)}</div>
          ${esc(checked)}
          ${visitors}
        </div>
        <div class="lang-toggle">
          <button class="${lang() === "ne" ? "on" : ""}" data-action="setLang" data-lang="ne">नेपाली</button>
          <button class="${lang() === "en" ? "on" : ""}" data-action="setLang" data-lang="en">EN</button>
        </div>
      </div>
    </header>`;
  }

  // ---------------------------------------------------------------------
  // Overview
  // ---------------------------------------------------------------------

  function renderOverview() {
    return state.fuel === "lpg" ? renderOverviewLPG() : renderOverviewFuel(state.fuel);
  }

  const ZONE_LABEL = {
    "terai-east": { ne: "तराई पूर्व/मध्य (चारली–धनगढी)", en: "Terai east/mid (Charali–Dhangadi)" },
    "midwest": { ne: "सुर्खेत, दाङ", en: "Surkhet, Dang" },
    "hills": { ne: "काठमाडौं, पोखरा, डिपायल", en: "Kathmandu, Pokhara, Dipayal" }
  };

  function renderOverviewFuel(fuel) {
    const s = t();
    const data = fuel === "petrol" ? PETROL : DIESEL;
    const fuelName = FUEL_DEFS.find((f) => f.id === fuel)[lang()];
    const note = FUEL_NOTES[fuel];

    // Row 1: 4 stat cards, mirroring LPG's 4-card row (3 real prices + a
    // network-size card in the same slot LPG uses for "bottling plants").
    const zoneCards = data.current.map((z) => ({
      label: ZONE_LABEL[z.zone][lang()],
      value: npr(z.nprPerLitre) + (lang() === "ne" ? "/लि." : "/L"),
      unit: `${s.asOf} ${data.asOf}`,
      srcId: data.sourceId, color: "#002B72"
    }));
    const statCards = [
      ...zoneCards,
      {
        label: lang() === "ne" ? "राष्ट्रिय डिपो सञ्जाल" : "Depots nationwide",
        value: num(NOC_DEPOTS.length),
        unit: lang() === "ne" ? "नेपाल आयल निगमको आफ्नै डिपो" : "Nepal Oil Corporation's own depots",
        srcId: NOC_DEPOTS_SOURCE_ID, color: "#1F7A4D"
      }
    ];

    // Row 2: price-history chart (left, spans 2) + a derived "price update
    // cadence" hero stat (right), in the same navy-card slot LPG uses for
    // its derived coverage estimate.
    const histHills = (data.history && data.history.hills) || [];
    const histKeys = Object.keys(data.history || {});
    const maxPrice = Math.max(1, ...histKeys.flatMap((k) => (data.history[k] || []).map((h) => h.npr)));
    const hillDates = histHills.map((h) => new Date(h.date + "T00:00:00Z").getTime()).sort((a, b) => a - b);
    const gaps = hillDates.slice(1).map((t2, i) => Math.round((t2 - hillDates[i]) / 86400000));
    const avgGap = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : 0;
    const daysSinceUpdate = hillDates.length ? Math.round((Date.now() - hillDates[hillDates.length - 1]) / 86400000) : 0;
    const cadencePct = avgGap ? Math.min(Math.round((daysSinceUpdate / avgGap) * 100), 100) : 0;

    // Row 3: depot list (left, mirrors the province summary list) + real
    // shared-infrastructure developments (right, mirrors "latest notices").
    const provName = (key) => (PROVINCES.find((p) => p.key === key) || {}).name || key;
    const minZone = Math.min(...data.current.map((z) => z.nprPerLitre));
    const maxZone = Math.max(...data.current.map((z) => z.nprPerLitre));
    const zoneOfDepot = (dep) => {
      const inZone = (towns) => towns.some((tn) => (dep.name + " " + dep.district).toLowerCase().includes(tn.toLowerCase().split(",")[0].split("/")[0].trim()));
      if (inZone(NOC_PRICE_ZONES[2].towns)) return "hills";
      if (inZone(NOC_PRICE_ZONES[1].towns)) return "midwest";
      return "terai-east";
    };
    const relatedDev = [
      { date: "2026-08-30", title: lang() === "ne" ? "कृष्णभीर राजमार्ग भत्किँदा साझा आपूर्ति मार्ग अवरुद्ध" : "Krishnabhir highway collapse disrupts the shared fuel corridor", cat: "supply", sourceIds: ["kp-0903"] },
      { date: "2026-09-04", title: langText(note), cat: "supply", sourceIds: note.sourceIds }
    ];

    return `
    <div class="view">
      <div class="stat-grid">
        ${statCards.map((c) => `
          <div class="card stat-card">
            <div class="stat-top"><span class="stat-label">${esc(c.label)}</span></div>
            <div class="stat-value" style="color:${c.color}">${c.value}</div>
            <div class="stat-unit">${esc(c.unit)}</div>
            ${citeLine(c.srcId)}
          </div>`).join("")}
      </div>

      <div class="two-col">
        <div class="card chart-card">
          <div class="chart-head">
            <div>
              <div class="card-title">${fuelName} ${lang() === "ne" ? "मूल्य इतिहास" : "price history"}</div>
              <div class="card-sub">${lang() === "ne" ? "रु/लिटर, भ्याट सहित — नेपाल आयल निगमको आधिकारिक सूचीबाट" : "NPR/litre, VAT inclusive — from NOC's official list"}</div>
            </div>
            <div class="legend">
              <span><i style="background:#002B72"></i>${lang() === "ne" ? "काठमाडौं/पोखरा/डिपायल" : "Kathmandu/Pokhara/Dipayal"}</span>
              <span><i style="background:#DC143C"></i>${lang() === "ne" ? "तराई पूर्व/मध्य" : "Terai east/mid"}</span>
            </div>
          </div>
          <div class="bars">
            ${(data.history.hills || []).slice().reverse().map((h, i) => {
              const te = ((data.history["terai-east"] || []).slice().reverse())[i];
              const hH = Math.round((h.npr / maxPrice) * 100);
              const teH = te ? Math.round((te.npr / maxPrice) * 100) : 0;
              return `<div class="bar-col">
                <div class="bar-total">${num(h.npr)}</div>
                <div class="bar-stack" style="flex-direction:row;align-items:flex-end;gap:3px;">
                  <div style="flex:1;height:${hH}%;background:#002B72;border-radius:3px 3px 0 0;"></div>
                  <div style="flex:1;height:${teH}%;background:#DC143C;border-radius:3px 3px 0 0;"></div>
                </div>
                <div class="bar-month">${h.date.slice(5)}</div>
              </div>`;
            }).join("")}
          </div>
          ${citeLine(data.sourceId)}
        </div>

        <div class="cover-card">
          <div class="card-title">${lang() === "ne" ? "मूल्य समीक्षा चक्र (अनुमानित)" : "Price review cadence (derived)"}</div>
          <div class="card-sub" style="color:rgba(255,255,255,.6)">${lang() === "ne" ? "अन्तिम अद्यावधिक भएको दिन ÷ औसत अन्तराल" : "Days since last update ÷ average interval"}</div>
          <div class="cover-big">
            <span class="cover-num">${num(avgGap)}</span>
          </div>
          <div class="cover-unit" style="margin-left:-4px;">${lang() === "ne" ? "औसत दिन/अद्यावधिक" : "avg. days/update"}</div>
          <div class="cover-track">
            <div class="cover-fill" style="width:${cadencePct}%"></div>
          </div>
          <div class="cover-scale"><span>0</span><span>${lang() === "ne" ? `अहिले: ${num(daysSinceUpdate)} दिन भयो` : `now: ${num(daysSinceUpdate)}d since last update`}</span></div>
          <p class="cover-note">${lang() === "ne"
            ? `अप्रिल–सेप्टेम्बर २०२६ को ${num(gaps.length)} आधिकारिक मूल्य अद्यावधिकबाट गणना गरिएको — यो कुनै आधिकारिक तालिका होइन।`
            : `Calculated from the ${num(gaps.length)} official price updates NOC published Apr–Sep 2026 — not an official schedule.`}</p>
        </div>
      </div>

      <div class="two-col">
        <div class="card panel">
          <div class="panel-head">
            <div class="card-title">${lang() === "ne" ? "डिपो एक नजरमा" : "Depots at a glance"}</div>
            <button class="link-btn" data-action="setView" data-view="depots">${esc(s.viewAll)} →</button>
          </div>
          <div class="prov-list">
            ${NOC_DEPOTS.map((d) => {
              const zone = zoneOfDepot(d);
              const price = data.current.find((z) => z.zone === zone).nprPerLitre;
              const fillPct = maxZone === minZone ? 100 : Math.round(((price - minZone) / (maxZone - minZone)) * 70) + 30;
              return `<div class="prov-row">
                <span class="prov-name">${esc(d.name)}</span>
                <div class="prov-track"><div class="prov-fill" style="width:${fillPct}%;background:#002B72"></div></div>
                <span class="prov-metric" style="color:#002B72">${npr(price)}</span>
              </div>`;
            }).join("")}
          </div>
        </div>

        <div class="card panel">
          <div class="panel-head">
            <div class="card-title">${lang() === "ne" ? "साझा पूर्वाधार घटनाक्रम" : "Shared-corridor developments"}</div>
          </div>
          <div>
            ${relatedDev.map((n) => `
              <div class="notice-mini">
                <div class="row-top">
                  <span class="tag" style="background:${CAT_COLOR[n.cat]}">${esc(CAT_LABELS[n.cat][lang()])}</span>
                  <span class="date-mono">${n.date}</span>
                </div>
                <div class="notice-mini-title">${esc(loc(n, "title"))}</div>
                ${citeLine(n.sourceIds)}
                ${n.titleNe ? "" : enOnlyBadge()}
              </div>`).join("")}
            <div class="footnote" style="padding:8px 0 2px;">${lang() === "ne"
              ? "यस इन्धनका लागि छुट्टै अभाव सूचना भेटिएन — माथिका दुवै घटना एलपी ग्यासले पनि प्रयोग गर्ने साझा ढुवानी मार्गसँग सम्बन्धित हुन्।"
              : "No shortage-specific notices exist for this fuel — the two events above are about the shared haulage route LPG also uses."}</div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function renderOverviewLPG() {
    const s = t();

    const statCards = [
      {
        label: s.officialPrice, value: npr(PRICE.official.npr), unit: `${s.asOf} ${PRICE.official.asOf}`,
        srcId: PRICE.official.sourceId, color: "#002B72"
      },
      {
        label: s.marketPrice, value: npr(PRICE.marketReportedRange.nprLow) + "–" + npr(PRICE.marketReportedRange.nprHigh),
        unit: `${s.asOf} ${PRICE.marketReportedRange.asOf}`, srcId: PRICE.marketReportedRange.sourceId, color: "#DC143C"
      },
      {
        label: s.dailyDemand, value: num(DEMAND_SUPPLY.kathmanduDailyDemand.cylinders),
        unit: lang() === "ne" ? "सिलिन्डर/दिन" : "cylinders/day", srcId: DEMAND_SUPPLY.kathmanduDailyDemand.sourceIds, color: "#002B72"
      },
      {
        label: s.totalPlants, value: num(BOTTLING_PLANTS.length),
        unit: lang() === "ne" ? "राष्ट्रिय संघमा दर्ता" : "registered nationwide", srcId: BOTTLING_PLANTS_SOURCE_ID, color: "#1F7A4D"
      }
    ];

    const maxTonnes = Math.max(...IMPORTS.nationalMonthly.map((m) => Math.max(m.tonnes, m.priorYearTonnes || 0, m.altTonnes || 0)));
    const bars = IMPORTS.nationalMonthly.map((m) => {
      const h = Math.round((m.tonnes / maxTonnes) * 100);
      const hp = m.priorYearTonnes ? Math.round((m.priorYearTonnes / maxTonnes) * 100) : 0;
      const altH = m.altTonnes ? Math.round((m.altTonnes / maxTonnes) * 100) : 0;
      return { ...m, h, hp, altH };
    });

    const coveragePct = Math.round(
      (DEMAND_SUPPLY.altRouteRelief.cylinders / 4 / DEMAND_SUPPLY.kathmanduDailyDemand.cylinders) * 100
    );

    const sortedProv = PROVINCES.slice().sort((a, b) => {
      const order = { critical: 0, watch: 1, regular: 2, easing: 3 };
      return order[a.status] - order[b.status];
    });

    return `
    <div class="view">
      <div class="stat-grid">
        ${statCards.map((c) => `
          <div class="card stat-card">
            <div class="stat-top">
              <span class="stat-label">${esc(c.label)}</span>
            </div>
            <div class="stat-value" style="color:${c.color}">${c.value}</div>
            <div class="stat-unit">${esc(c.unit)}</div>
            ${citeLine(c.srcId)}
          </div>`).join("")}
      </div>

      <div class="two-col">
        <div class="card chart-card">
          <div class="chart-head">
            <div>
              <div class="card-title">${esc(s.chartTitle)}</div>
              <div class="card-sub">${esc(s.chartSub)}</div>
            </div>
            <div class="legend">
              <span><i style="background:#002B72"></i>${esc(s.legendCurrentYear)}</span>
              <span><i style="background:#B9C2D6"></i>${esc(s.legendPriorYear)}</span>
            </div>
          </div>
          <div class="bars">
            ${bars.map((b) => {
              const cylinders = Math.round((b.tonnes * 1000) / KG_PER_CYLINDER);
              return `
              <div class="bar-col">
                <div class="bar-total">${num(Math.round(b.tonnes))} t<br><span style="opacity:.6;font-size:9.5px;">≈${num(cylinders)}</span></div>
                <div class="bar-stack" style="position:relative;">
                  ${b.altH ? `<div style="position:absolute;left:-2px;right:-2px;top:${100 - b.altH}%;border-top:2px dashed #DC143C;" title="${lang() === "ne" ? "अर्को प्रतिवेदित अंक" : "Alternate reported figure"}: ${num(Math.round(b.altTonnes))} t (${src(b.altSourceId).org}, ${src(b.altSourceId).date})"></div>` : ""}
                  <div class="bar-main" style="height:${b.h}%;background:#002B72;"></div>
                  ${b.hp ? `<div style="height:${b.hp}%;background:#B9C2D6;margin-top:2px;border-radius:3px 3px 0 0;" title="Prior year: ${b.priorYearTonnes} t"></div>` : ""}
                </div>
                <div class="bar-month">${esc(b.period.split("(")[1] ? b.period.split("(")[1].replace(")", "") : b.period)}</div>
              </div>`;
            }).join("")}
            <div class="bar-col">
              <div class="bar-total" style="color:#DC143C;">?</div>
              <div class="bar-stack" style="border:2px dashed #C3C9D6;border-radius:3px;position:relative;">
                <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:9.5px;color:#8A93A6;text-align:center;padding:4px;line-height:1.3;">${lang() === "ne" ? "अझै प्रकाशित छैन" : "Not yet published"}</div>
              </div>
              <div class="bar-month">Bhadra</div>
            </div>
          </div>
          <div style="background:#FFF4D1;border:1px solid #EBD79A;border-radius:6px;padding:8px 10px;font-size:11.5px;color:#6A5410;line-height:1.5;">
            ${lang() === "ne" ? "भदौ २०८३ किन खाली छ? " : "Why is Bhadra empty? "}${esc(IMPORTS.bhadraNote)}
          </div>
          <div class="footnote">
            ${lang() === "ne"
              ? "≈ चिन्ह भएको संख्या यस ड्यासबोर्डले टन ÷ १४.२ के.जी. बाट अनुमान गरेको हो — कुनै स्रोतले सिलिन्डर गणना गरेको छैन। चैत, वैशाख र जेठको रातो थोप्ले रेखाले सोही महिनाका लागि अर्को समाचार लेखले दिएको फरक अंक देखाउँछ (दुवै तल उद्धृत) — असार महिनाको लागि भन्सार विभागले अझै मासिक तथ्यांक प्रकाशित गर्दैन, त्यसैले त्यो एउटै स्रोत (NOC प्रमुख कार्यकारी अधिकृतको भनाइ) बाट लिइएको हो।"
              : "The ≈ figures are this dashboard's own estimate (tonnes ÷ 14.2 kg) — no source reports monthly cylinder counts directly. The dashed red line on Chaitra/Baisakh/Jestha marks a different figure a separate news article gave for the same month (both cited below) — a real discrepancy in the reporting, not resolved here. Ashadh has no primary customs release yet either, so it relies on that same single NOC-executive citation."}
          </div>
          ${citeLine([...new Set(bars.flatMap((b) => [b.sourceId, b.altSourceId]).filter(Boolean))])}
          ${citeLine(IMPORTS.bhadraNoteSourceId)}
        </div>

        <div class="cover-card">
          <div class="card-title">${esc(s.coverTitle)}</div>
          <div class="card-sub" style="color:rgba(255,255,255,.6)">${esc(s.coverSub)}</div>
          <div class="cover-big">
            <span class="cover-num">${num(coveragePct)}%</span>
          </div>
          <div style="display:flex;justify-content:center;margin:8px 0;">
            ${renderCylinderGauge(coveragePct, 76)}
          </div>
          <p class="cover-note">${esc(s.coverNote)}</p>
        </div>
      </div>

      <div class="card report-pad">
        <div class="report-title">${lang() === "ne" ? "आयातको तथ्य जाँच (आधिकारिक भन्सार तथ्यांक)" : "Import fact-check (primary customs data)"}</div>
        <p class="report-body">${lang() === "ne"
          ? `भन्सार विभागले आफैं प्रकाशित गरेको HS कोड ${IMPORTS.customsShrawanLPG.hsCode} ("${IMPORTS.customsShrawanLPG.description}") अनुसार, ${IMPORTS.customsShrawanLPG.period} मा ${num(Math.round(IMPORTS.customsShrawanLPG.kg / 1000))} टन (${num(IMPORTS.customsShrawanLPG.kg)} के.जी.) एलपी ग्यास आयात भयो — मूल्य रु ${num((IMPORTS.customsShrawanLPG.valueRsThousand / 1e6).toFixed(2))} अर्ब, भन्सार राजस्व रु ${num((IMPORTS.customsShrawanLPG.revenueRsThousand / 1e6).toFixed(2))} अर्ब। यो समाचारमा उद्धृत ५७,३१५ टनको भन्दा फरक ०.०३% मात्र छ।`
          : `Per Department of Customs' own published data (HS code ${IMPORTS.customsShrawanLPG.hsCode}, "${IMPORTS.customsShrawanLPG.description}"), ${IMPORTS.customsShrawanLPG.period} saw ${num(Math.round(IMPORTS.customsShrawanLPG.kg / 1000))} tonnes (${num(IMPORTS.customsShrawanLPG.kg)} kg) of LPG imported — worth NPR ${(IMPORTS.customsShrawanLPG.valueRsThousand / 1e6).toFixed(2)}B, with NPR ${(IMPORTS.customsShrawanLPG.revenueRsThousand / 1e6).toFixed(2)}B collected in customs revenue. That's within 0.03% of the 57,315 t figure news reporting cited for the same month — a useful cross-check that the two agree.`}
          ${lang() === "ne" ? ` एउटा वास्तविक (अनुमानित होइन) दैनिक सिलिन्डर संख्या पनि भेटियो: ${IMPORTS.bhadraSingleDay.date} मा ${num(IMPORTS.bhadraSingleDay.tonnes)} टन (${num(IMPORTS.bhadraSingleDay.cylinders)} सिलिन्डर बराबर) आयात भएको प्रतिवेदन छ।` : ` One real (not estimated) daily cylinder figure surfaced too: ${IMPORTS.bhadraSingleDay.date} reportedly saw ${num(IMPORTS.bhadraSingleDay.tonnes)} t imported — about ${num(IMPORTS.bhadraSingleDay.cylinders)} cylinders.`}
        </p>
        ${citeLine([IMPORTS.customsShrawanLPG.sourceId, IMPORTS.bhadraSingleDay.sourceId])}
      </div>

      <div class="two-col">
        <div class="card panel">
          <div class="panel-head">
            <div class="card-title">${esc(s.provTitle)}</div>
            <button class="link-btn" data-action="setView" data-view="provinces">${esc(s.viewAll)} →</button>
          </div>
          <div class="prov-list">
            ${sortedProv.map((p) => {
              const meta = STATUS_META[p.status];
              const count = BOTTLING_PLANTS.filter((pl) => pl.province === p.key).length;
              return `<div class="prov-row">
                <span class="prov-name">${esc(p.name)}</span>
                <div class="prov-track"><div class="prov-fill" style="width:${Math.min(count * 4, 100)}%;background:${meta.color}"></div></div>
                <span class="prov-metric" style="color:${meta.color}">${esc(meta[lang()])}</span>
              </div>`;
            }).join("")}
          </div>
        </div>

        <div class="card panel">
          <div class="panel-head">
            <div class="card-title">${esc(s.latestTitle)}</div>
            <button class="link-btn" data-action="setView" data-view="notices">${esc(s.viewAll)} →</button>
          </div>
          <div>
            ${NOTICES.slice(0, 4).map((n) => `
              <div class="notice-mini">
                <div class="row-top">
                  <span class="tag" style="background:${CAT_COLOR[n.cat]}">${esc(CAT_LABELS[n.cat][lang()])}</span>
                  <span class="date-mono">${n.date}</span>
                </div>
                <div class="notice-mini-title">${esc(loc(n, "title"))}</div>
                ${citeLine(n.sourceIds)}
                ${n.titleNe ? "" : enOnlyBadge()}
              </div>`).join("")}
          </div>
        </div>
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------------
  // Notices
  // ---------------------------------------------------------------------

  function renderNotices() {
    const s = t();
    const cats = ["all", "quota", "price", "supply", "political", "enforce"];
    const filtered = NOTICES.filter((n) => state.cat === "all" || n.cat === state.cat);
    return `
    <div class="view">
      <div class="chip-row">
        ${cats.map((c) => `<button class="chip ${state.cat === c ? "on" : ""}" data-action="setCat" data-cat="${c}">${esc(CAT_LABELS[c][lang()])}</button>`).join("")}
      </div>
      <div class="notice-grid">
        ${filtered.map((n) => `
          <article class="card notice-card">
            <div class="row-top">
              <span class="tag" style="background:${CAT_COLOR[n.cat]}">${esc(CAT_LABELS[n.cat][lang()])}</span>
              <span class="date-mono">${n.date}</span>
            </div>
            <h3 class="notice-title">${esc(loc(n, "title"))}</h3>
            <p class="notice-body">${esc(loc(n, "body"))}</p>
            ${n.titleNe ? "" : enOnlyBadge()}
            <div class="notice-foot">
              ${citeLine(n.sourceIds)}
            </div>
          </article>`).join("")}
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------------
  // Provinces
  // ---------------------------------------------------------------------

  function renderProvinces() {
    const s = t();
    const selP = PROVINCES.find((p) => p.key === state.prov) || PROVINCES[0];
    const count = BOTTLING_PLANTS.filter((pl) => pl.province === selP.key).length;
    return `
    <div class="view">
      <div class="prov-grid">
        ${PROVINCES.map((p) => {
          const meta = STATUS_META[p.status];
          const on = state.prov === p.key;
          const c = BOTTLING_PLANTS.filter((pl) => pl.province === p.key).length;
          return `<button class="prov-tile ${on ? "selected" : ""}" data-action="setProv" data-prov="${p.key}">
            <div class="tile-top">
              <span class="tile-no">${num(p.no)}</span>
              <span class="tile-dot" style="background:${meta.color}"></span>
            </div>
            <div class="tile-name">${esc(p.name)}</div>
            <div class="tile-status" style="color:${meta.color}">${esc(meta[lang()])}</div>
            <div class="prov-track" style="margin-top:11px;"><div class="prov-fill" style="width:${Math.min(c * 4, 100)}%;background:${meta.color}"></div></div>
            <div class="tile-metric">${num(c)} ${esc(s.plantsInProvince).toLowerCase()}</div>
          </button>`;
        }).join("")}
      </div>

      <div class="card prov-detail">
        <div>
          <div class="prov-detail-label">${esc(s.selectedLabel)}</div>
          <div class="prov-detail-name">${esc(selP.name)}</div>
          <p class="prov-detail-note">${esc(loc(selP, "basis"))}</p>
          ${selP.basisNe ? "" : enOnlyBadge()}
          ${citeLine(selP.sourceIds)}
        </div>
        <div class="fact-grid">
          <div class="fact-card">
            <div class="fact-k">${esc(s.plantsInProvince)}</div>
            <div class="fact-v">${num(count)}</div>
          </div>
          <div class="fact-card">
            <div class="fact-k">${lang() === "ne" ? "अवस्था" : "Status"}</div>
            <div class="fact-v" style="color:${STATUS_META[selP.status].color}">${esc(STATUS_META[selP.status][lang()])}</div>
          </div>
        </div>
      </div>
      <div class="disclaimer">${esc(s.provDisclaimer)}</div>
    </div>`;
  }

  // ---------------------------------------------------------------------
  // Bottling plants (formerly "Depots")
  // ---------------------------------------------------------------------

  function renderDepots() {
    return state.fuel === "lpg" ? renderDepotsLPG() : renderDepotsFuel(state.fuel);
  }

  function renderDepotsFuel(fuel) {
    const s = t();
    const q = state.query.trim().toLowerCase();
    const provName = (key) => (PROVINCES.find((p) => p.key === key) || {}).name || key;
    const data = fuel === "petrol" ? PETROL : DIESEL;
    const zoneForDepot = (dep) => {
      // NOC's price zones are defined by town clusters, not province; map each
      // depot's own town/district to the matching zone group.
      const inZone = (towns) => towns.some((t2) => (dep.name + " " + dep.district).toLowerCase().includes(t2.toLowerCase().split(",")[0].split("/")[0].trim()));
      if (inZone(NOC_PRICE_ZONES[2].towns)) return "hills";
      if (inZone(NOC_PRICE_ZONES[1].towns)) return "midwest";
      return "terai-east";
    };
    const depots = NOC_DEPOTS.filter((d) => {
      if (!q) return true;
      return (d.name + " " + d.district + " " + provName(d.province)).toLowerCase().indexOf(q) >= 0;
    });
    return `
    <div class="view">
      <div class="tool-row">
        <input class="search-input" id="plantSearch" value="${esc(state.query)}" placeholder="${esc(s.searchPlaceholder)}">
        <span class="count-mono">${num(depots.length)} / ${num(NOC_DEPOTS.length)}</span>
      </div>
      ${citeLine(NOC_DEPOTS_SOURCE_ID)}
      <div class="card table-wrap">
        <div class="dtable" style="grid-template-columns: minmax(140px,1.4fr) minmax(100px,1fr) minmax(110px,1fr) minmax(90px,.8fr);">
          <div class="dtable-head" style="display:contents;">
            <div>${esc(s.thName)}</div><div>${esc(s.thDistrict)}</div><div>${esc(s.thProvince)}</div><div>${lang() === "ne" ? "मूल्य/लि." : "Price/L"}</div>
          </div>
          ${depots.map((d) => {
            const zone = zoneForDepot(d);
            const price = data.current.find((c) => c.zone === zone);
            return `<div class="dtable-row">
              <div class="dcell-name">${esc(d.name)}</div>
              <div class="dcell-prov">${esc(d.district)}</div>
              <div class="dcell-prov">${esc(provName(d.province))}</div>
              <div class="dcell-prov mono">${price ? npr(price.nprPerLitre) : "—"}</div>
            </div>`;
          }).join("")}
        </div>
      </div>
      <div class="disclaimer">${lang() === "ne"
        ? "यी नेपाल आयल निगमका आफ्नै डिपो/मूल्य क्षेत्र हुन् (निजी बोतलिङ प्लान्ट होइन)। मूल्य क्षेत्र-अनुसार लागू हुन्छ, व्यक्तिगत डिपो अनुसार होइन।"
        : "These are Nepal Oil Corporation's own depots/price zones (not private bottling plants). Price applies per zone, not per individual depot."}</div>
    </div>`;
  }

  function renderDepotsLPG() {
    const s = t();
    const q = state.query.trim().toLowerCase();
    const provName = (key) => (PROVINCES.find((p) => p.key === key) || {}).name || key;
    const plants = BOTTLING_PLANTS.filter((d) => {
      if (!q) return true;
      return (d.name + " " + d.district + " " + provName(d.province)).toLowerCase().indexOf(q) >= 0;
    });
    return `
    <div class="view">
      <div class="tool-row">
        <input class="search-input" id="plantSearch" value="${esc(state.query)}" placeholder="${esc(s.searchPlaceholder)}">
        <span class="count-mono">${num(plants.length)} / ${num(BOTTLING_PLANTS.length)}</span>
      </div>
      ${citeLine(BOTTLING_PLANTS_SOURCE_ID)}
      <div class="card table-wrap">
        <div class="dtable">
          <div class="dtable-head" style="display:contents;">
            <div>${esc(s.thName)}</div><div>${esc(s.thDistrict)}</div><div>${esc(s.thProvince)}</div>
          </div>
          ${plants.map((d) => `
            <div class="dtable-row">
              <div class="dcell-name">${esc(d.name)}</div>
              <div class="dcell-prov">${esc(d.district)}</div>
              <div class="dcell-prov">${esc(provName(d.province))}</div>
            </div>`).join("")}
        </div>
      </div>
      <div class="disclaimer">${lang() === "ne"
        ? "यी नेपाल एलपी ग्यास उद्योग संघमा दर्ता बोतलिङ प्लान्टहरू हुन्। मौज्दात वा दैनिक उत्पादन तथ्यांक सार्वजनिक रूपमा उपलब्ध छैन, त्यसैले यो तालिकामा राखिएको छैन।"
        : "These are the LPG bottling plants registered with the Nepal L.P. Gas Industry Association. Live stock levels or daily output are not publicly published, so this table does not show them."}</div>
    </div>`;
  }

  // ---------------------------------------------------------------------
  // Timeline
  // ---------------------------------------------------------------------

  function renderCylinderGauge(pct, size) {
    const p = Math.max(0, Math.min(100, pct));
    const W = 120, H = 210;
    // Cylinder silhouette: valve, shoulder/cap, body — union of these three
    // shapes is the clip region the fill rect is masked against.
    const shapes = `
      <rect x="50" y="4" width="20" height="16" rx="3"/>
      <rect x="40" y="20" width="40" height="28" rx="9"/>
      <rect x="22" y="48" width="76" height="158" rx="19"/>
    `;
    const fillTop = 4 + (H - 4) * (1 - p / 100);
    const uid = "cyl" + Math.round(Math.random() * 1e9);
    return `
    <svg viewBox="0 0 ${W} ${H}" width="${size}" height="${Math.round(size * (H / W))}" role="img" aria-label="${p}% filled">
      <defs><clipPath id="${uid}">${shapes}</clipPath></defs>
      <g fill="none" stroke="rgba(255,255,255,.3)" stroke-width="3">${shapes}</g>
      <g clip-path="url(#${uid})">
        <rect x="0" y="${fillTop.toFixed(1)}" width="${W}" height="${H}" fill="#DC143C"/>
        <rect x="0" y="${fillTop.toFixed(1)}" width="${W}" height="3" fill="#fff" opacity=".55"/>
      </g>
      <g fill="none" stroke="#fff" stroke-width="2" opacity=".4">${shapes}</g>
    </svg>`;
  }

  function renderPriceLineChart(points) {
    const W = 760, H = 220, padL = 56, padR = 20, padT = 18, padB = 34;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const toTime = (d) => new Date(d + "T00:00:00Z").getTime();
    const t0 = toTime(points[0].date), t1 = toTime(points[points.length - 1].date);
    const span = Math.max(1, t1 - t0);
    const values = points.map((p) => p.equivNpr);
    const minV = Math.min(...values), maxV = Math.max(...values);
    const vPad = Math.max(20, Math.round((maxV - minV) * 0.2));
    const yMin = minV - vPad, yMax = maxV + vPad;
    const x = (d) => padL + ((toTime(d) - t0) / span) * plotW;
    const y = (v) => padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;

    const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.date).toFixed(1)} ${y(p.equivNpr).toFixed(1)}`).join(" ");
    const baseY = (padT + plotH).toFixed(1);
    const areaD = `${pathD} L ${x(points[points.length - 1].date).toFixed(1)} ${baseY} L ${x(points[0].date).toFixed(1)} ${baseY} Z`;

    const tickCount = 4;
    const tickVals = Array.from({ length: tickCount + 1 }, (_, i) => Math.round(yMin + ((yMax - yMin) * i) / tickCount));

    return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="LPG price trend, ${points[0].date} to ${points[points.length - 1].date}">
      ${tickVals.map((v) => `
        <line x1="${padL}" y1="${y(v).toFixed(1)}" x2="${W - padR}" y2="${y(v).toFixed(1)}" stroke="#EDF0F6" stroke-width="1"/>
        <text x="${padL - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="10.5" font-family="'IBM Plex Mono',monospace" fill="#8A93A6">${num(v)}</text>
      `).join("")}
      <path d="${areaD}" fill="#002B72" fill-opacity="0.07" stroke="none"/>
      <path d="${pathD}" fill="none" stroke="#002B72" stroke-width="2.5"/>
      ${points.map((p) => `
        <circle cx="${x(p.date).toFixed(1)}" cy="${y(p.equivNpr).toFixed(1)}" r="${p.halfCylinder ? 5 : 4}" fill="${p.halfCylinder ? "#DC143C" : "#002B72"}" stroke="#fff" stroke-width="1.5"/>
        <text x="${x(p.date).toFixed(1)}" y="${(y(p.equivNpr) - 12).toFixed(1)}" text-anchor="middle" font-size="10.5" font-family="'IBM Plex Mono',monospace" fill="#4A5265">${p.halfCylinder ? num(p.npr) + "*" : num(p.npr)}</text>
      `).join("")}
      ${points.map((p) => `<text x="${x(p.date).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#8A93A6">${p.date.slice(5)}</text>`).join("")}
    </svg>`;
  }

  function renderTimeline() {
    const priceNote = lang() === "ne"
      ? "* १ जुलाईको बिन्दुले ७.१ के.जी. आधा सिलिन्डरको वास्तविक मूल्य (रु १,०३०) हो — यहाँ पूर्ण-सिलिन्डर-समकक्षमा देखाइएको।"
      : "* The 1 Jul point is the actual half-cylinder (7.1 kg) price of NPR 1,030 — plotted here at its full-cylinder equivalent.";
    return `
    <div class="view">
      <div class="card chart-card">
        <div class="chart-head">
          <div>
            <div class="card-title">${lang() === "ne" ? "एलपी ग्यास मूल्य प्रवृत्ति" : "LPG price trend"}</div>
            <div class="card-sub">${lang() === "ne" ? "रु/१४.२ के.जी. सिलिन्डर (समकक्ष) — अप्रिल–सेप्टेम्बर २०२६, नेपाल आयल निगमको आधिकारिक तालिकाबाट" : "NPR per 14.2 kg cylinder (equivalent) — Apr–Sep 2026, from NOC's official price table"}</div>
          </div>
        </div>
        ${renderPriceLineChart(LPG_PRICE_HISTORY)}
        <div class="footnote">${esc(priceNote)}</div>
        ${citeLine(LPG_PRICE_HISTORY_SOURCE_ID)}
      </div>
      <div class="card timeline-card">
        <div class="tl-track">
          ${TIMELINE.map((e) => `
            <div class="tl-item">
              <span class="tl-dot" style="background:${e.hot ? "#DC143C" : "#002B72"}"></span>
              <div class="tl-date" style="color:${e.hot ? "#DC143C" : "#002B72"}">${e.date}</div>
              <div class="tl-title">${esc(loc(e, "title"))}</div>
              <div class="tl-body">${esc(loc(e, "body"))}</div>
              ${citeLine(e.sourceIds)}
            </div>`).join("")}
        </div>
      </div>
      ${TIMELINE.some((e) => !e.titleNe) ? enOnlyBadge() : ""}
    </div>`;
  }

  // ---------------------------------------------------------------------
  // Sources & method
  // ---------------------------------------------------------------------

  const SOURCE_KIND_META = {
    gov: { color: "#1F7A4D", ne: "सरकारी स्रोत", en: "Government" },
    govmedia: { color: "#0B6E99", ne: "सरकारी सञ्चार माध्यम", en: "State media" },
    assoc: { color: "#6B2D8C", ne: "उद्योग संघ", en: "Industry assoc." },
    news: { color: "#6B7488", ne: "स्वतन्त्र समाचार", en: "Independent news" }
  };

  function renderSources() {
    const s = t();
    const counts = SOURCES.reduce((acc, s2) => {
      acc[s2.kind] = (acc[s2.kind] || 0) + 1;
      return acc;
    }, {});
    return `
    <div class="view">
      <div class="report-grid">
        <div class="card report-pad">
          <div class="report-title">${esc(s.sourcesTitle)}</div>
          <p class="report-body">${lang() === "ne"
            ? "यस ड्यासबोर्डका सबै संख्या तलका आधिकारिक प्रकाशन वा समाचार प्रतिवेदनबाट लिइएका हुन्, प्रत्येकसँग प्रकाशन मिति र लिंक छ। जहाँ सार्वजनिक तथ्यांक उपलब्ध छैन (जस्तै प्रति-डिपो मौज्दात, प्रदेशगत लाइनको समय), त्यो फिल्ड हटाइएको छ वा 'सार्वजनिक तथ्यांक छैन' भनी स्पष्ट लेखिएको छ — कुनै संख्या बनाइएको छैन।"
            : "Every figure in this dashboard is taken from an official publication or a news report cited below, with its date and link. Where public data does not exist at the granularity the source design implied (per-depot cylinder stock, province-level queue hours), that field has been removed or explicitly marked as unavailable — nothing has been invented."}</p>
        </div>
        <div class="card report-pad">
          <div class="report-title">${lang() === "ne" ? "स्रोतको किसिम" : "Where the primary data comes from"}</div>
          <p class="report-body">${lang() === "ne"
            ? "जहाँ सम्भव भयो, यो ड्यासबोर्डले सरकारी निकायको आफ्नै प्रकाशन प्रयोग गर्छ — नेपाल आयल निगमको मूल्य/आयात पृष्ठ र भन्सार विभागको वैदेशिक व्यापार तथ्याङ्क (HS कोड स्तरमा), दुवै सिधै पढेर पुष्टि गरिएको। समाचार स्रोतहरू घटनाक्रम, उद्धरण र त्यस्ता संख्याका लागि प्रयोग भएका छन् जुन कुनै सरकारी निकायले सार्वजनिक गर्दैन।"
            : "Where possible, this dashboard uses a government body's own publication directly — Nepal Oil Corporation's price and import pages, and the Department of Customs' Foreign Trade Statistics at HS-code level. The daily price job reads NOC's HTML when the runner can reach it, then Hamro Patro's depot-zone table. If both are blocked, GlobalPetrolPrices' Nepal headline petrol and diesel rates update only the Kathmandu, Pokhara, and Dipayal zone. Other zones and LPG are kept, not guessed. News sources are used for events, quotes, and figures no government body publishes."}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
            ${Object.keys(SOURCE_KIND_META).map((k) => counts[k] ? `<span class="tag" style="background:${SOURCE_KIND_META[k].color}">${num(counts[k])} ${esc(SOURCE_KIND_META[k][lang()])}</span>` : "").join("")}
          </div>
        </div>
      </div>
      <div class="report-grid">
        <div class="card report-pad">
          <div class="report-title">${lang() === "ne" ? "थाहा भएका सीमाहरू" : "Known limitations"}</div>
          <p class="report-body">${lang() === "ne"
            ? "प्रदेशगत 'अवस्था' यो ड्यासबोर्डको आफ्नै विश्लेषण हो (बोतलिङ प्लान्ट गणना + उद्धृत प्रतिवेदन), सरकारी सूचकांक होइन। माथिको इन्धन लेबल चाहिँ दैनिक समाचार शीर्षकबाट आफैँ बदलिन्छ र २१ दिनसम्म अभावको शीर्षक नआए हट्छ। समाचार स्रोतहरू फरक-फरक मितिमा फरक-फरक 'दैनिक माग' अंक दिन्छन् (३५,०००–४०,००० र १००,०००); यहाँ बढी पटक दोहोरिएको ४०,००० प्रयोग गरिएको छ, मिति सहित। भदौ २०८३ को महिनागत भन्सार तथ्यांक अझै प्रकाशित भएको छैन — कारण माथि 'मासिक एलपी ग्यास आयात' कार्डमा उल्लेख छ। निगमको मूल्य दैनिक रूपमा पढिन्छ। noc.org.np र हाम्रो पात्रो दुवै नखुले GlobalPetrolPrices को पेट्रोल र डिजेल दर काठमाडौं/पोखरा/दिपायलमा मात्र लाग्छ। अरू क्षेत्र र एलपी ग्यास अनुमान गरिँदैन। सबै स्रोत असफल भएमा अघिल्लो मूल्य फाइल नै रहन्छ।"
            : "Province-level \"status\" is this dashboard's own analysis (bottling-plant counts + cited reporting), not a government index. The fuel label at the top is separate: the daily job sets it from shortage headlines in the watched news feeds over the last 21 days, and it drops when those headlines age out. News sources give different \"daily demand\" figures on different dates (35,000–40,000 and 100,000); this dashboard uses the more frequently repeated 40,000 figure, with its date shown wherever it appears. Bhadra 2083's monthly customs figures are not published yet — see the note on the \"Monthly LPG imports\" card. NOC prices are re-fetched daily. If noc.org.np and the fallback both fail, the previous price file is kept. Notices are not auto-written."}</p>
        </div>
      </div>
      <div class="card sources-list">
        ${SOURCES.map((s2, i) => `
          <div class="source-row">
            <span class="source-no">${num(i + 1)}</span>
            <div style="flex:1;min-width:0;">
              <div class="source-name"><a href="${esc(s2.url)}" target="_blank" rel="noopener">${esc(s2.name)}</a></div>
              <div class="source-org">${esc(s2.org)}${s2.date ? " · " + s2.date : ""}</div>
            </div>
            <span class="tag" style="background:${SOURCE_KIND_META[s2.kind].color};flex:none;">${esc(SOURCE_KIND_META[s2.kind][lang()])}</span>
          </div>`).join("")}
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------------
  // Root render
  // ---------------------------------------------------------------------

  function renderView() {
    switch (state.view) {
      case "overview": return renderOverview();
      case "notices": return renderNotices();
      case "provinces": return renderProvinces();
      case "depots": return renderDepots();
      case "timeline": return renderTimeline();
      case "sources": return renderSources();
      default: return renderOverview();
    }
  }

  function render(opts) {
    const root = document.getElementById("app");
    const keep = opts && opts.keepFocus;
    const sel = keep && document.getElementById(keep);
    const cursor = sel ? sel.selectionStart : null;
    writeHash();
    document.documentElement.lang = state.lang === "ne" ? "ne" : "en";
    root.innerHTML = `
      <div class="layout ${state.navOpen ? "nav-open" : ""}">
        ${renderSidebar()}
        <div class="main-col">
          ${renderTopbar()}
          ${isStale() ? `<div class="sample-banner"><span class="sample-dot"></span>${esc(t().staleBanner)}</div>` : ""}
          <main>${renderView()}</main>
          <div style="padding:0 22px 24px;">
            <div class="footer-note">${esc(t().footerNote)}</div>
          </div>
        </div>
      </div>`;
    const search = document.getElementById("plantSearch");
    if (search) {
      search.oninput = (e) => { state.query = e.target.value; render({ keepFocus: "plantSearch" }); };
    }
    if (keep) {
      const el = document.getElementById(keep);
      if (el && typeof el.focus === "function") {
        el.focus();
        if (cursor != null && el.setSelectionRange) {
          try { el.setSelectionRange(cursor, cursor); } catch (err) { /* ignore */ }
        }
      }
    }
  }

  function onClick(e) {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.getAttribute("data-action");
    if (action === "toggleNav") { state.navOpen = !state.navOpen; render(); }
    else if (action === "closeNav") { state.navOpen = false; render(); }
    else if (action === "setView") {
      state.view = el.getAttribute("data-view");
      state.navOpen = false;
      render();
    }
    else if (action === "setFuel") {
      state.fuel = el.getAttribute("data-fuel");
      const allowed = viewsForFuel(state.fuel).map((v) => v.id);
      if (!allowed.includes(state.view)) state.view = "overview";
      state.query = "";
      state.navOpen = false;
      render();
    }
    else if (action === "setLang") { state.lang = el.getAttribute("data-lang"); render(); }
    else if (action === "setCat") { state.cat = el.getAttribute("data-cat"); render(); }
    else if (action === "setProv") { state.prov = el.getAttribute("data-prov"); render(); }
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyHash();
    const root = document.getElementById("app");
    root.addEventListener("click", onClick);
    window.addEventListener("hashchange", () => { applyHash(); render(); });
    render();
    loadVisitors();
  });
})();
