/* Worth Hearing — GB Grid Curtailment & Household Bills Explorer Data (No cross-brand links) */
export const SOURCES = {
  "neso-bm": {
    id: "neso-bm", chip: "SRC 01", category: "Grid Operations",
    title: "NESO Balancing Mechanism & Constraint Cost Data (2018–2026)",
    publisher: "National Energy System Operator (NESO) / WastedWind", date: "2025–2026",
    detail: "GB grid constraint costs reached roughly £1.46bn in calendar year 2025, with over 98% of curtailed wind located behind Scottish B4 and B6 transmission boundaries. Late 2026 year-to-date curtailment passed £2.2bn and total system balancing costs passed £4.1bn.",
    url: "https://www.neso.energy/", verifyNote: "Primary operator portal.",
    citation: "National Energy System Operator (NESO), Balancing Mechanism & Constraint Cost Data (2018–2026): 2025 constraints ~£1.46bn (>98% behind Scottish B4/B6 boundaries); late 2026 YTD curtailment >£2.2bn; total balancing >£4.1bn."
  },
  "nao-2026": {
    id: "nao-2026", chip: "SRC 02", category: "Public Audit",
    title: "Upgrading the Electricity Transmission Network (2025–26 & 2030)",
    publisher: "National Audit Office (NAO)", date: "September 2026",
    detail: "NAO reports GB electricity constraint costs reached roughly £1.9bn in financial year 2025–26 (up from £0.6bn in 2018–19, in 2024 prices). Depending on transmission delivery timescales, annual constraint costs could reach up to £7.8bn by 2030 if major reinforcements slip.",
    url: "https://www.nao.org.uk/", verifyNote: "2025–26 financial year basis differs from 2025 calendar year (~£1.46bn).",
    citation: "National Audit Office (NAO), Upgrading the electricity transmission network (2026): 2025–26 constraints ~£1.9bn (vs £0.6bn in 2018–19, 2024 prices); 2030 projection range up to £7.8bn/yr if transmission upgrades are delayed."
  },
  "rema-2025": {
    id: "rema-2025", chip: "SRC 03", category: "UK Policy",
    title: "Review of Electricity Market Arrangements (REMA) Summer Update 2025",
    publisher: "Department for Energy Security and Net Zero (DESNZ)", date: "July 2025",
    detail: "Following a three-year consultation on nodal and zonal wholesale electricity pricing, the UK Government formally rejected zonal pricing in favour of Reformed National Pricing paired with accelerated physical transmission expansion.",
    url: "https://www.gov.uk/government/publications/review-of-electricity-market-arrangements-rema-summer-update-2025",
    verifyNote: "Verified UK Government publication URL.",
    citation: "DESNZ, Review of Electricity Market Arrangements (REMA): Summer Update 2025 (July 2025). Formal rejection of zonal wholesale pricing in favour of Reformed National Pricing."
  },
  "egl-projects": {
    id: "egl-projects", chip: "SRC 04", category: "Infrastructure",
    title: "Eastern Green Link 1 & Eastern Green Link 2 HVDC Projects",
    publisher: "SP Energy Networks, SSEN Transmission, National Grid / Ofgem", date: "Targeting from 2029",
    detail: "Two subsea/underground HVDC links adding 4 GW of north–south capacity for roughly £6.8bn combined. EGL1 links Torness (East Lothian) to Hawthorn Pit (County Durham): 2 GW, ~£2.5bn. EGL2 links Peterhead (Aberdeenshire) to Drax (North Yorkshire): 2 GW, ~£4.3bn. Both target completion from 2029 with licence milestones running into 2030.",
    url: "https://www.easterngreenlink2.co.uk/", verifyNote: "EGL1 companion site: https://www.easterngreenlink1.co.uk/",
    citation: "Eastern Green Link 1 (Torness–Hawthorn Pit, 2 GW, ~£2.5bn) & Eastern Green Link 2 (Peterhead–Drax, 2 GW, ~£4.3bn): combined 4 GW / ~£6.8bn subsea HVDC reinforcements targeting from 2029."
  },
  "neso-etys": {
    id: "neso-etys", chip: "SRC 05", category: "Network Spec",
    title: "Electricity Ten Year Statement (ETYS) — B4 & B6 Boundaries",
    publisher: "National Energy System Operator (NESO)", date: "2025–2026",
    detail: "The B6 boundary marks the transfer bottleneck between southern Scotland and northern England. Baseline secure transfer capability sits around 6.3–6.7 GW (~6.5 GW nominal), combining two onshore AC corridors with the 2.2 GW Western HVDC Link.",
    url: "https://www.neso.energy/", verifyNote: "6.5 GW nominal midpoint used as baseline.",
    citation: "NESO Electricity Ten Year Statement (ETYS): B6 boundary nominal secure transfer capability approx. 6.3–6.7 GW (incl. onshore AC corridors and Western HVDC Link)."
  },
  "scot-parl-s7m": {
    id: "scot-parl-s7m", chip: "SRC 06", category: "Parliament",
    title: "Scottish Parliament Official Report — Motion S7M-02053",
    publisher: "Scottish Parliament (data.parliament.scot, OPL v3.0)", date: "17 November 2026",
    detail: "Energy Prices and the Cost of Living debate and divisions, sourced directly from Scottish Parliament Open Data under Open Parliament Licence v3.0. Main motion S7M-02053 passed 75–41 across five amendment divisions.",
    url: "https://data.parliament.scot/",
    verifyNote: "Open Parliament Licence v3.0 open-data portal (motion S7M-02053, 17 Nov 2026).",
    citation: "Scottish Parliament Official Report, 17 November 2026, Motion S7M-02053 (Energy Prices and the Cost of Living), passed 75–41. Source: data.parliament.scot (OPL v3.0)."
  },
  "scot-consent-consult": {
    id: "scot-consent-consult", chip: "SRC 07", category: "Consultation",
    title: "Scottish Energy Consenting Reform — Public Consultation",
    publisher: "Scottish Government (consult.gov.scot)", date: "16 Dec 2026 – 12 Mar 2027",
    detail: "Live statutory consultation on reforming energy consenting processes in Scotland — the key devolved lever over how fast onshore wind and transmission projects clear planning.",
    url: "https://consult.gov.scot/planning/scottish-energy-consenting-reform-proposals-for-a/",
    verifyNote: "Opens 16 Dec 2026; closes 12 Mar 2027.",
    citation: "Scottish Government, Scottish Energy Consenting Reform consultation (opened 16 December 2026, closes 12 March 2027): https://consult.gov.scot/planning/scottish-energy-consenting-reform-proposals-for-a/"
  },
  "uk-petition": {
    id: "uk-petition", chip: "SRC 08", category: "UK Petition",
    title: "UK Parliament Petition #791635 (Verify Live Status)",
    publisher: "UK Parliament Petitions", date: "Submitted 2026",
    detail: "\"Give regions with surplus wind cheaper power and cap grid curtailment bills.\" Verify live post-moderation status on Parliament's page before citing signature totals.",
    url: "https://petition.parliament.uk/petitions/791635",
    verifyNote: "Verify live post-moderation status before sharing signature totals.",
    citation: "UK Parliament Petition #791635, Give regions with surplus wind cheaper power and cap grid curtailment bills (verify live post-moderation): https://petition.parliament.uk/petitions/791635"
  }
};

export const FALLBACK_GRID_TELEMETRY = {
  intensity_g_co2: 57, wind_pct: 65.4, gas_pct: 8.9, scotland_wind_pct: 84.1, source_mode: "offline_snapshot"
};

export const SIM_MODEL = {
  baselineWindGw: 13.0, localDemandGw: 3.4, baselineB6Gw: 6.5, householdsGb: 28_000_000,
  baselineConstraintGbp: 1_460_000_000, baselineExcessGw: 3.1, exponent: 1.25,
  zonalDemandResponsePct: 0.24, zonalSignalDiscountPct: 0.28,
  b6Stops: [
    { id: "baseline", label: "Baseline", gw: 6.5 },
    { id: "egl1", label: "+2 GW EGL1", gw: 8.5 },
    { id: "egl12", label: "+4 GW EGL1+2", gw: 10.5 },
    { id: "beyond", label: "+6 GW 2030+", gw: 12.5 }
  ]
};

export const START_SCENARIOS = [
  { id: "today", step: "1", label: "Today's Bottleneck", summary: "13 GW wind, current B6 grid, single national price.", wind: 13.0, b6Index: 0, market: "national" },
  { id: "subsea", step: "2", label: "Build £6.8bn Cables", summary: "Add 4 GW subsea capacity via EGL1 & EGL2 (from 2029).", wind: 13.0, b6Index: 2, market: "national" },
  { id: "zonal", step: "3", label: "Add Zonal Pricing", summary: "Regional price signal (rejected by DESNZ in July 2025).", wind: 13.0, b6Index: 0, market: "zonal" }
];

export const ACTION_CARDS = [
  {
    tag: "Westminster · Reserved", date: "Verify live post-moderation",
    title: "UK Parliament Petition #791635",
    body: "Wholesale pricing rules, Ofgem regulation, and grid balancing sit with Westminster. Check live status before sharing signature counts.",
    linkLabel: "Check petition status",
    linkUrl: "https://petition.parliament.uk/petitions/791635",
    sourceId: "uk-petition",
    voteNote: "DESNZ rejected zonal pricing in the July 2025 REMA update.", voteSourceId: "rema-2025"
  },
  {
    tag: "Holyrood · Devolved", date: "16 Dec 2026 – 12 Mar 2027",
    title: "Scottish Energy Consenting Reform",
    body: "Planning and consenting rules in Scotland shape how fast onshore wind and transmission reinforcements clear approval.",
    linkLabel: "Open consult.gov.scot",
    linkUrl: "https://consult.gov.scot/planning/scottish-energy-consenting-reform-proposals-for-a/",
    sourceId: "scot-consent-consult",
    voteNote: "Scottish Parliament motion S7M-02053 passed 75–41 on 17 Nov 2026.", voteSourceId: "scot-parl-s7m"
  }
];

export const TIMELINE = [
  { id: "y2018", year: "2018–19", shortLabel: "2018–19", kind: "Measured Baseline", kindClass: "measured", headline: "Constraints stood at £0.6bn in 2018–19 prices", summary: "Before post-2020 offshore wind expansion accelerated north of the border, annual GB transmission constraint costs sat at roughly £0.6bn in 2024 prices (NAO retrospective series).", metricA: { label: "Constraint Cost", value: "£0.6bn", sub: "2024 prices · FY 2018–19" }, metricB: { label: "Per Household", value: "~£21", sub: "Across ~28m GB homes" }, chartValueBn: 0.6, chartKind: "actual", sourceIds: ["nao-2026", "neso-bm"] },
  { id: "y2021", year: "2021–22", shortLabel: "2021–22", kind: "Market Context", kindClass: "policy", headline: "Wholesale gas volatility amplifies constraint costs", summary: "Replacing curtailed Scottish wind with gas-fired generation south of B6 becomes far more expensive during the global gas price spike. REMA opens in 2022 to examine zonal pricing.", metricA: { label: "Core Driver", value: "Gas Spread", sub: "Wind bids vs gas offers" }, metricB: { label: "Policy Review", value: "REMA Opens", sub: "3-year market debate" }, chartValueBn: null, chartKind: "milestone", sourceIds: ["neso-bm", "rema-2025"] },
  { id: "y2025-cal", year: "2025", shortLabel: "2025", kind: "Measured Outturn", kindClass: "alert", headline: "Calendar year 2025 constraints reach ~£1.46bn", summary: "Over 98% of curtailed wind sits behind Scottish B4 and B6 boundaries. Turning down clean output north of the border forces replacement generation south.", metricA: { label: "2025 Constraints", value: "~£1.46bn", sub: "NESO calendar-year data" }, metricB: { label: "Scottish Share", value: ">98%", sub: "Curtailed behind B4 / B6" }, chartValueBn: 1.46, chartKind: "actual", sourceIds: ["neso-bm", "neso-etys"] },
  { id: "y2025-07", year: "Jul 2025", shortLabel: "Jul '25", kind: "Policy Decision", kindClass: "policy", headline: "DESNZ rejects zonal pricing in REMA Summer Update", summary: "UK ministers rule out zonal wholesale pricing in favour of Reformed National Pricing and physical grid expansion — keeping one GB wholesale price while relying on new cables.", metricA: { label: "Decision", value: "National", sub: "Reformed National Pricing" }, metricB: { label: "Zonal Pricing", value: "Rejected", sub: "DESNZ REMA Update" }, chartValueBn: null, chartKind: "milestone", sourceIds: ["rema-2025"] },
  { id: "y2025-fy", year: "2025–26", shortLabel: "FY 25–26", kind: "NAO Audit Figure", kindClass: "alert", headline: "NAO puts 2025–26 financial year constraints at ~£1.9bn", summary: "The National Audit Office measures FY 2025–26 constraint costs at roughly £1.9bn — more than triple the 2018–19 real-terms baseline.", metricA: { label: "FY 2025–26", value: "~£1.9bn", sub: "NAO audited estimate" }, metricB: { label: "Since 2018–19", value: "3.2×", sub: "From £0.6bn real baseline" }, chartValueBn: 1.9, chartKind: "actual", sourceIds: ["nao-2026"] },
  { id: "y2026-late", year: "Late 2026", shortLabel: "Late '26", kind: "Active Dispute", kindClass: "alert", headline: "YTD curtailment passes £2.2bn; total balancing >£4.1bn", summary: "Late 2026 year-to-date curtailment passes £2.2bn with total system balancing exceeding £4.1bn. Scottish Parliament passes S7M-02053 (75–41) on 17 Nov 2026.", metricA: { label: "2026 YTD Curtail.", value: ">£2.2bn", sub: "Total balancing >£4.1bn" }, metricB: { label: "S7M-02053 Vote", value: "75–41", sub: "17 Nov 2026 · OPL v3.0" }, chartValueBn: 2.2, chartKind: "actual", sourceIds: ["neso-bm", "scot-parl-s7m", "scot-consent-consult", "uk-petition"] },
  { id: "y2029", year: "2029", shortLabel: "2029", kind: "Delivery Target", kindClass: "infra", headline: "EGL1 & EGL2 subsea HVDC links target first service", summary: "Two 2 GW HVDC links — EGL1 (Torness–Hawthorn Pit, ~£2.5bn) and EGL2 (Peterhead–Drax, ~£4.3bn) — aim to add 4 GW around the onshore B6 bottleneck.", metricA: { label: "New Capacity", value: "+4.0 GW", sub: "EGL1 (2 GW) + EGL2 (2 GW)" }, metricB: { label: "Combined Cost", value: "~£6.8bn", sub: "Subsea + underground HVDC" }, chartValueBn: null, chartKind: "milestone", sourceIds: ["egl-projects", "neso-etys"] },
  { id: "y2030", year: "2030", shortLabel: "2030", kind: "NAO Risk Ceiling", kindClass: "projection", headline: "Up to £7.8bn/yr if transmission build slips", summary: "NAO warns that 2030 constraint costs depend sharply on delivery speed: delays to EGL1/EGL2 and onshore upgrades could push annual costs up to £7.8bn.", metricA: { label: "Delay Ceiling", value: "Up to £7.8bn", sub: "NAO 2030 risk projection" }, metricB: { label: "Per Household", value: "Up to ~£279", sub: "Indicative (~28m GB homes)" }, chartValueBn: 7.8, chartKind: "projection", sourceIds: ["nao-2026", "egl-projects"] }
];

export const MAP_GEOMETRY = {
  scotlandPath: "M125 60 L165 48 L205 56 L222 86 L246 98 L242 132 L258 158 L236 184 L212 192 L226 218 L240 232 L208 248 L178 246 L154 260 L134 252 L118 232 L104 206 L112 178 L98 156 L108 130 L96 106 L112 80 Z",
  orkneyPath: "M172 22 L192 18 L198 32 L178 36 Z",
  shetlandPath: "M212 6 L224 4 L228 24 L214 26 Z",
  hebridesPath: "M76 92 L88 86 L92 118 L78 138 L70 116 Z",
  englandWalesPath: "M154 260 L178 246 L208 248 L240 232 L258 258 L266 292 L286 322 L302 356 L326 384 L318 416 L342 436 L332 458 L296 472 L248 484 L196 492 L134 514 L108 504 L132 478 L168 462 L152 440 L122 434 L118 402 L138 384 L134 356 L154 334 L144 302 Z",
  b4Line: "M108 148 Q175 138 250 162",
  b6Line: "M138 256 Q194 236 252 246",
  nodes: {
    highland: { x: 162, y: 102, short: "Highland" }, peterhead: { x: 244, y: 138, short: "Peterhead" },
    central: { x: 184, y: 204, short: "Central Belt" }, torness: { x: 230, y: 224, short: "Torness" },
    hunterston: { x: 146, y: 224, short: "Hunterston" }, hawthorn: { x: 266, y: 294, short: "Hawthorn Pit" },
    drax: { x: 268, y: 344, short: "Drax" }, connah: { x: 158, y: 356, short: "Connah's Quay" },
    midlands: { x: 236, y: 398, short: "Midlands" }, southGas: { x: 274, y: 452, short: "South Load" }
  },
  corridors: {
    onshoreNorth: "M162 102 Q170 152 184 204", onshoreEast: "M244 138 Q232 178 184 204",
    b6AcEast: "M184 204 Q226 244 266 294", b6AcWest: "M184 204 Q168 286 236 398",
    westernHvdc: "M146 224 Q102 288 158 356", egl1Subsea: "M230 224 Q298 250 266 294",
    egl2Subsea: "M244 138 Q358 228 268 344", southTrunk: "M266 294 Q264 374 274 452",
    midlandsTrunk: "M268 344 Q256 400 274 452", westTrunk: "M158 356 Q204 416 274 452"
  }
};
