import {
  SOURCES, FALLBACK_GRID_TELEMETRY, SIM_MODEL, START_SCENARIOS, ACTION_CARDS, TIMELINE, MAP_GEOMETRY
} from "./grid-data.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const state = {
  windGw: SIM_MODEL.baselineWindGw, b6Index: 0, marketModel: "national",
  flowPlaying: !prefersReducedMotion, timelineIndex: 2, sim: null
};
const els = {};
const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}
function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}
function getPalette() {
  const isLight = document.documentElement.dataset.theme === "light";
  return isLight
    ? { wind: "#0F6E6A", egl: "#0F6E6A", spillRgb: "169, 59, 37", gasRgb: "110, 83, 39", barActual: "#0F6E6A", barAlert: "#C04A32", barProj: "#111318", grid: "#DDD6C7", axis: "#8B8477", text: "#111318", muted: "#565C66", markerFill: "#FFFFFF" }
    : { wind: "#4EA8A2", egl: "#4EA8A2", spillRgb: "232, 130, 107", gasRgb: "217, 164, 65", barActual: "#4EA8A2", barAlert: "#E8826B", barProj: "#9FA8B6", grid: "#2B3342", axis: "#6B7280", text: "#F4F6F9", muted: "#9FA8B6", markerFill: "#181C24" };
}
function syncRangeCss(input) {
  const min = Number(input.min || 0), max = Number(input.max || 100), val = Number(input.value || 0);
  input.style.setProperty("--progress", `${max > min ? ((val - min) / (max - min)) * 100 : 0}%`);
}

function renderTelemetry(data) {
  const isLive = data.source_mode === "live";
  els.telemetryBadge.dataset.mode = isLive ? "live" : "offline";
  els.telemetryModeText.textContent = isLive ? "LIVE" : "SNAPSHOT";
  const sw = Number.isFinite(Number(data.scotland_wind_pct)) ? Math.round(Number(data.scotland_wind_pct)) : 84;
  const gw = Number.isFinite(Number(data.wind_pct)) ? Math.round(Number(data.wind_pct)) : 65;
  const co2 = Number.isFinite(Number(data.intensity_g_co2)) ? Math.round(Number(data.intensity_g_co2)) : 57;
  els.telemetryLine.textContent = `Scotland wind ${sw}% · GB wind ${gw}% · ${co2} gCO₂/kWh`;
}
async function fetchTelemetry() {
  els.telemetryRefresh.disabled = true;
  els.telemetryRefresh.textContent = "…";
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 2200);
  try {
    const r = await fetch("/api/grid", { signal: c.signal, cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const p = await r.json();
    renderTelemetry({ ...FALLBACK_GRID_TELEMETRY, ...p, source_mode: p.source_mode === "live" ? "live" : "offline_snapshot" });
  } catch {
    renderTelemetry(FALLBACK_GRID_TELEMETRY);
  } finally {
    clearTimeout(t);
    els.telemetryRefresh.disabled = false;
    els.telemetryRefresh.textContent = "Refresh";
  }
}

function computeSimulation() {
  const stop = SIM_MODEL.b6Stops[state.b6Index] || SIM_MODEL.b6Stops[0];
  const exportNeeded = Math.max(0, state.windGw - SIM_MODEL.localDemandGw);
  const exportedGw = Math.min(exportNeeded, stop.gw);
  const rawCurtailedGw = Math.max(0, exportNeeded - stop.gw);
  const isZonal = state.marketModel === "zonal";
  const curtailedGw = Math.max(0, rawCurtailedGw - (isZonal ? rawCurtailedGw * SIM_MODEL.zonalDemandResponsePct : 0));
  const pricingFactor = isZonal ? 1 - SIM_MODEL.zonalSignalDiscountPct : 1;
  const annualCostGbp = curtailedGw > 0 ? SIM_MODEL.baselineConstraintGbp * Math.pow(curtailedGw / SIM_MODEL.baselineExcessGw, SIM_MODEL.exponent) * pricingFactor : 0;
  return {
    windGw: state.windGw, b6CapGw: stop.gw, b6Label: stop.label, exportedGw, rawCurtailedGw, curtailedGw,
    isZonal, pricingFactor, costBn: annualCostGbp / 1e9, householdGbp: annualCostGbp / SIM_MODEL.householdsGb,
    savingBn: (SIM_MODEL.baselineConstraintGbp - annualCostGbp) / 1e9
  };
}

function renderSimulator() {
  const s = computeSimulation();
  state.sim = s;
  els.windOutput.textContent = `${s.windGw.toFixed(1)} GW`;
  els.b6Output.textContent = `${s.b6Label} (${s.b6CapGw.toFixed(1)} GW)`;
  syncRangeCss(els.windSlider);
  syncRangeCss(els.b6Slider);

  els.scenarioBar.querySelectorAll("button").forEach((btn) => {
    const sc = START_SCENARIOS.find((i) => i.id === btn.dataset.scenarioId);
    const active = sc && sc.wind === state.windGw && sc.b6Index === state.b6Index && sc.market === state.marketModel;
    btn.classList.toggle("is-active", Boolean(active));
    btn.setAttribute("aria-pressed", String(Boolean(active)));
  });
  els.b6Stops.querySelectorAll("button").forEach((btn, idx) => {
    btn.classList.toggle("is-active", idx === state.b6Index);
    btn.setAttribute("aria-pressed", String(idx === state.b6Index));
  });

  els.resCost.textContent = `£${s.costBn.toFixed(2)}bn`;
  els.resCost.classList.toggle("text-alert", s.costBn > 1.55);
  els.resCost.classList.toggle("text-live", s.costBn < 0.75);
  const deltaBn = s.costBn - 1.46;
  els.resDelta.textContent = Math.abs(deltaBn) < 0.02 ? "Matches 2025 outturn (~£1.46bn)" : deltaBn < 0 ? `£${Math.abs(deltaBn).toFixed(2)}bn lower than 2025 baseline` : `+£${deltaBn.toFixed(2)}bn higher than 2025 baseline`;
  els.resFlowNote.textContent = `${s.exportedGw.toFixed(1)} GW flows south · ${s.curtailedGw.toFixed(1)} GW curtailed behind B6`;
  els.resBill.textContent = `£${s.householdGbp.toFixed(2)} / yr`;
  if (Math.abs(s.savingBn) < 0.02) {
    els.resSavingLine.textContent = "Same as 2025 baseline outturn";
    els.resSavingLine.className = "gc-hero-detail";
  } else if (s.savingBn > 0) {
    els.resSavingLine.textContent = `Saves ~£${((s.savingBn * 1e9) / SIM_MODEL.householdsGb).toFixed(2)} / home / yr (£${s.savingBn.toFixed(2)}bn GB total)`;
    els.resSavingLine.className = "gc-hero-detail text-live";
  } else {
    els.resSavingLine.textContent = `Adds ~£${((Math.abs(s.savingBn) * 1e9) / SIM_MODEL.householdsGb).toFixed(2)} / home / yr (£${Math.abs(s.savingBn).toFixed(2)}bn GB total)`;
    els.resSavingLine.className = "gc-hero-detail text-alert";
  }

  const rows = [
    ["1. Scottish wind − local demand", `${s.windGw.toFixed(1)} − ${SIM_MODEL.localDemandGw.toFixed(1)} = ${Math.max(0, s.windGw - SIM_MODEL.localDemandGw).toFixed(1)} GW`],
    [`2. B6 export cap (${s.b6Label})`, `${s.b6CapGw.toFixed(1)} GW max transfer`],
    ["3. Raw surplus behind B6", `${s.rawCurtailedGw.toFixed(2)} GW`],
    ["4. Market model adjustment", s.isZonal ? `−${(SIM_MODEL.zonalDemandResponsePct * 100).toFixed(0)}% local load · ×${s.pricingFactor.toFixed(2)} signal` : "×1.00 (Reformed National)"],
    ["5. Effective curtailed wind", `${s.curtailedGw.toFixed(2)} GW`],
    ["6. £1.46bn × (curt / 3.1)^1.25 × factor", `£${s.costBn.toFixed(2)}bn / yr`],
    ["7. Divided by 28,000,000 GB homes", `£${s.householdGbp.toFixed(2)} / yr`]
  ];
  els.formulaRows.replaceChildren(...rows.map(([l, v]) => { const r = el("div", "gc-formula-row"); r.append(el("span", "", l), el("strong", "", v)); return r; }));

  const egl1 = $("cor-egl1Subsea"), egl2 = $("cor-egl2Subsea");
  if (egl1) { egl1.classList.toggle("is-online", state.b6Index >= 1); egl1.classList.toggle("is-planned", state.b6Index < 1); }
  if (egl2) { egl2.classList.toggle("is-online", state.b6Index >= 2); egl2.classList.toggle("is-planned", state.b6Index < 2); }
}

const pathSamples = {};
let canvasCtx = null, animFrameId = null, particles = [], lastTick = 0;
function sampleSvgPath(d, count = 40) {
  const temp = svgEl("path", { d }); els.gbMapSvg.appendChild(temp);
  const len = temp.getTotalLength(), pts = [];
  for (let i = 0; i <= count; i++) { const p = temp.getPointAtLength((len * i) / count); pts.push({ x: p.x, y: p.y }); }
  temp.remove(); return pts;
}
function pointOnSamples(samples, t) {
  const s = Math.max(0, Math.min(1, t)) * (samples.length - 1), i = Math.floor(s), f = s - i;
  const a = samples[i], b = samples[Math.min(samples.length - 1, i + 1)];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}
function buildMapSvg() {
  $("path-scotland").setAttribute("d", MAP_GEOMETRY.scotlandPath);
  $("path-orkney").setAttribute("d", MAP_GEOMETRY.orkneyPath);
  $("path-shetland").setAttribute("d", MAP_GEOMETRY.shetlandPath);
  $("path-hebrides").setAttribute("d", MAP_GEOMETRY.hebridesPath);
  $("path-engwales").setAttribute("d", MAP_GEOMETRY.englandWalesPath);
  $("line-b4").setAttribute("d", MAP_GEOMETRY.b4Line);
  $("line-b6").setAttribute("d", MAP_GEOMETRY.b6Line);
  const cor = $("map-corridors");
  [["onshoreNorth","corridor-base"],["onshoreEast","corridor-base"],["b6AcEast","corridor-base"],["b6AcWest","corridor-base"],["westernHvdc","corridor-base"],["egl1Subsea","corridor-egl"],["egl2Subsea","corridor-egl"],["southTrunk","corridor-gas"],["midlandsTrunk","corridor-gas"],["westTrunk","corridor-base"]].forEach(([k, cls]) => {
    cor.appendChild(svgEl("path", { id: `cor-${k}`, d: MAP_GEOMETRY.corridors[k], class: cls }));
    pathSamples[k] = sampleSvgPath(MAP_GEOMETRY.corridors[k], 40);
  });
  const ng = $("map-nodes");
  [["highland","node-dot-wind",-58,-11],["peterhead","node-dot-egl",10,-4],["central","node-dot",-82,4],["torness","node-dot-egl",10,4],["hunterston","node-dot",-76,3],["hawthorn","node-dot-egl",10,4],["drax","node-dot-egl",10,4],["connah","node-dot",-42,18],["midlands","node-dot-gas",10,4],["southGas","node-dot-gas",-32,20]].forEach(([k, cls, dx, dy]) => {
    const n = MAP_GEOMETRY.nodes[k];
    ng.appendChild(svgEl("circle", { cx: n.x, cy: n.y, r: 4.5, class: `node-dot ${cls}` }));
    const lbl = svgEl("text", { x: n.x + dx, y: n.y + dy, class: "node-label node-label-bg" }); lbl.textContent = n.short; ng.appendChild(lbl);
  });
}
function initParticles() {
  particles = [];
  [["onshoreNorth","wind",8],["onshoreEast","wind",6],["b6AcEast","wind",7],["b6AcWest","wind",6],["westernHvdc","wind",6],["egl1Subsea","egl1",7],["egl2Subsea","egl2",8],["southTrunk","gas",6],["midlandsTrunk","gas",5]].forEach(([route, kind, count]) => {
    for (let i = 0; i < count; i++) particles.push({ route, kind, t: i / count, speed: 0.22 + (i % 3) * 0.04 });
  });
  for (let i = 0; i < 16; i++) particles.push({ route: null, kind: "spill", t: i / 16, angle: Math.PI * 0.68 + (i % 8) * 0.26 - 0.85, originX: i % 2 === 0 ? 182 : 204, originY: i % 2 === 0 ? 242 : 150, speed: 0.45 + (i % 4) * 0.08 });
}
function resizeCanvas() {
  const rect = els.mapStage.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  els.flowCanvas.width = Math.max(1, Math.round(rect.width * dpr));
  els.flowCanvas.height = Math.max(1, Math.round(rect.height * dpr));
  canvasCtx = els.flowCanvas.getContext("2d");
  canvasCtx.setTransform(dpr * (rect.width / 420), 0, 0, dpr * (rect.height / 560), 0, 0);
}
function drawFlowFrame(dt) {
  if (!canvasCtx) return;
  const ctx = canvasCtx, c = getPalette(), s = state.sim || computeSimulation();
  ctx.clearRect(0, 0, 420, 560);
  const windFactor = 0.45 + (s.windGw / 20) * 1.15;
  const spillActive = s.curtailedGw > 0.15, spillStrength = Math.min(1, s.curtailedGw / 6);
  if (spillActive) {
    ctx.fillStyle = `rgba(${c.spillRgb}, ${(0.08 + spillStrength * 0.16).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(192, 244, 48 + spillStrength * 18, 13 + spillStrength * 6, -0.1, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of particles) {
    if (state.flowPlaying) p.t = (p.t + dt * p.speed * (p.kind === "wind" ? windFactor : 1)) % 1;
    if (p.kind === "egl1" && state.b6Index < 1) continue;
    if (p.kind === "egl2" && state.b6Index < 2) continue;
    if (p.kind === "spill") {
      if (!spillActive) continue;
      const dist = 6 + p.t * (30 + spillStrength * 34);
      ctx.fillStyle = `rgba(${c.spillRgb}, ${((1 - p.t) * (0.45 + spillStrength * 0.5)).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.originX + Math.cos(p.angle) * dist, p.originY + Math.sin(p.angle) * dist * 0.52, 2.8 + (1 - p.t) * 1.6, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    if (p.kind === "gas") {
      if (!spillActive) continue;
      const pt = pointOnSamples(pathSamples[p.route], p.t);
      ctx.fillStyle = `rgba(${c.gasRgb}, ${(0.55 + spillStrength * 0.4).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    const pt = pointOnSamples(pathSamples[p.route], p.t);
    ctx.fillStyle = p.kind.startsWith("egl") ? c.egl : c.wind;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, p.kind.startsWith("egl") ? 3.6 : 3.0, 0, Math.PI * 2); ctx.fill();
  }
}
function animate(now) {
  const dt = lastTick ? Math.min(0.05, (now - lastTick) / 1000) : 0.016;
  lastTick = now; drawFlowFrame(dt);
  animFrameId = state.flowPlaying ? requestAnimationFrame(animate) : null;
}

function renderTimelineChart() {
  const svg = els.timelineChart, c = getPalette();
  svg.replaceChildren();
  const padL = 54, padR = 24, padT = 22, padB = 34, chartW = 900 - padL - padR, chartH = 186 - padT - padB, maxBn = 8.4;
  [0, 2, 4, 6, 8].forEach((val) => {
    const y = padT + chartH - (val / maxBn) * chartH;
    svg.appendChild(svgEl("line", { x1: padL, x2: 900 - padR, y1: y, y2: y, stroke: val === 0 ? c.axis : c.grid, "stroke-width": val === 0 ? 1.4 : 1, "stroke-dasharray": val === 0 ? "" : "3 4" }));
    const t = svgEl("text", { x: padL - 10, y: y + 4, "text-anchor": "end", "font-family": "ui-monospace, monospace", "font-size": 11, fill: c.muted });
    t.textContent = `£${val}bn`; svg.appendChild(t);
  });
  const stepW = chartW / TIMELINE.length;
  TIMELINE.forEach((item, idx) => {
    const cx = padL + stepW * idx + stepW / 2, isActive = idx === state.timelineIndex;
    const hit = svgEl("g", { tabindex: "0", role: "button", "aria-label": `${item.year}: ${item.headline}`, style: "cursor:pointer" });
    hit.addEventListener("click", () => selectTimeline(idx));
    hit.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectTimeline(idx); } });
    if (isActive) {
      hit.appendChild(svgEl("line", { x1: cx, x2: cx, y1: padT - 12, y2: padT + chartH + 4, stroke: c.wind, "stroke-width": 1.4, "stroke-dasharray": "3 3" }));
      hit.appendChild(svgEl("rect", { x: cx - stepW * 0.36, y: padT + chartH + 1, width: stepW * 0.72, height: 3.5, fill: c.text }));
    }
    if (item.chartValueBn !== null) {
      const h = (item.chartValueBn / maxBn) * chartH, y = padT + chartH - h, barW = Math.min(50, stepW * 0.56), isProj = item.chartKind === "projection";
      hit.appendChild(svgEl("rect", { x: cx - barW / 2, y, width: barW, height: Math.max(4, h), fill: isProj ? c.barProj : item.kindClass === "alert" ? c.barAlert : c.barActual, "fill-opacity": isProj ? 0.78 : 1, stroke: isActive ? c.text : "none", "stroke-width": isActive ? 2 : 0, "stroke-dasharray": isProj ? "4 3" : "" }));
      const vl = svgEl("text", { x: cx, y: y - 6, "text-anchor": "middle", "font-family": "ui-monospace, monospace", "font-size": 10.5, "font-weight": 700, fill: c.text });
      vl.textContent = isProj ? `≤£${item.chartValueBn}bn` : item.id === "y2026-late" ? `>£${item.chartValueBn}bn` : `£${item.chartValueBn}bn`; hit.appendChild(vl);
    } else {
      const my = padT + chartH - 18;
      hit.appendChild(svgEl("line", { x1: cx, x2: cx, y1: my + 8, y2: padT + chartH, stroke: c.barActual, "stroke-width": 1.4, "stroke-dasharray": "2 2" }));
      hit.appendChild(svgEl("polygon", { points: `${cx},${my - 7} ${cx + 7},${my} ${cx},${my + 7} ${cx - 7},${my}`, fill: isActive ? c.text : c.markerFill, stroke: c.barActual, "stroke-width": 2 }));
    }
    const xl = svgEl("text", { x: cx, y: 172, "text-anchor": "middle", "font-family": "ui-monospace, monospace", "font-size": 10.5, "font-weight": isActive ? 700 : 500, fill: isActive ? c.text : c.muted });
    xl.textContent = item.shortLabel; hit.appendChild(xl); svg.appendChild(hit);
  });
}

function selectTimeline(idx) {
  state.timelineIndex = Math.max(0, Math.min(TIMELINE.length - 1, idx));
  const item = TIMELINE[state.timelineIndex];
  els.timelineTicks.querySelectorAll("button").forEach((b, i) => { b.classList.toggle("is-active", i === state.timelineIndex); b.setAttribute("aria-pressed", String(i === state.timelineIndex)); });
  els.msYear.textContent = item.year; els.msBadge.textContent = item.kind; els.msBadge.dataset.kind = item.kindClass;
  els.msHeadline.textContent = item.headline; els.msSummary.textContent = item.summary;
  els.msKpiALabel.textContent = item.metricA.label; els.msKpiAVal.textContent = item.metricA.value; els.msKpiASub.textContent = item.metricA.sub;
  els.msKpiBLabel.textContent = item.metricB.label; els.msKpiBVal.textContent = item.metricB.value; els.msKpiBSub.textContent = item.metricB.sub;
  els.msSources.replaceChildren(...item.sourceIds.map((id) => SOURCES[id]).filter(Boolean).map((src) => {
    const ch = el("button", "gc-src-chip", `${src.chip} · ${src.category}`); ch.type = "button"; ch.addEventListener("click", () => openDrawer(src.id)); return ch;
  }));
  renderTimelineChart();
}

let activeSource = null;
function openDrawer(id) {
  const src = SOURCES[id]; if (!src) return; activeSource = src;
  els.drawerChip.textContent = src.chip; els.drawerCategory.textContent = src.category;
  els.drawerTitle.textContent = src.title; els.drawerPublisher.textContent = src.publisher;
  els.drawerDate.textContent = src.date; els.drawerDetail.textContent = src.detail;
  els.drawerVerify.textContent = src.verifyNote || ""; els.drawerVerify.hidden = !src.verifyNote;
  els.drawerCitation.textContent = src.citation; els.copyStatus.textContent = "";
  els.drawerUrl.href = src.url || "#"; els.drawerUrl.hidden = !src.url;
  if (!els.drawer.open) els.drawer.showModal();
}

function init() {
  [["telemetryBadge","telemetry-badge"],["telemetryModeText","telemetry-mode-text"],["telemetryLine","telemetry-line"],["telemetryRefresh","telemetry-refresh"],["motionToggle","motion-toggle"],["scenarioBar","scenario-bar"],["mapStage","map-stage"],["gbMapSvg","gb-map-svg"],["flowCanvas","flow-canvas"],["resCost","res-cost"],["resDelta","res-delta"],["resFlowNote","res-flow-note"],["resBill","res-bill"],["resSavingLine","res-saving-line"],["windSlider","wind-slider"],["windOutput","wind-output"],["b6Slider","b6-slider"],["b6Output","b6-output"],["b6Stops","b6-stops"],["formulaRows","formula-rows"],["timelineChart","timeline-chart"],["timelineTicks","timeline-ticks"],["msYear","ms-year"],["msBadge","ms-badge"],["msHeadline","ms-headline"],["msSummary","ms-summary"],["msSources","ms-sources"],["msKpiALabel","ms-kpi-a-label"],["msKpiAVal","ms-kpi-a-val"],["msKpiASub","ms-kpi-a-sub"],["msKpiBLabel","ms-kpi-b-label"],["msKpiBVal","ms-kpi-b-val"],["msKpiBSub","ms-kpi-b-sub"],["actionGrid","action-grid"],["sourceList","source-list"],["drawer","evidence-drawer"],["drawerChip","drawer-chip"],["drawerCategory","drawer-category"],["drawerTitle","drawer-title"],["drawerPublisher","drawer-publisher"],["drawerDate","drawer-date"],["drawerDetail","drawer-detail"],["drawerVerify","drawer-verify"],["drawerCitation","drawer-citation"],["drawerUrl","drawer-url"],["drawerClose","drawer-close"],["copyCitationBtn","copy-citation-btn"],["copyStatus","copy-status"]].forEach(([p, i]) => { els[p] = $(i); });

  els.scenarioBar.replaceChildren(...START_SCENARIOS.map((sc) => {
    const b = el("button", "gc-scenario-btn"); b.type = "button"; b.dataset.scenarioId = sc.id;
    const top = el("span", "gc-scenario-top"); top.append(el("span", "gc-scenario-step", sc.step), el("strong", "", sc.label));
    b.append(top, el("small", "", sc.summary));
    b.addEventListener("click", () => {
      state.windGw = sc.wind; state.b6Index = sc.b6Index; state.marketModel = sc.market;
      els.windSlider.value = String(sc.wind); els.b6Slider.value = String(sc.b6Index);
      document.querySelectorAll('input[name="market-model"]').forEach((r) => { r.checked = r.value === sc.market; });
      renderSimulator(); if (!state.flowPlaying) drawFlowFrame(0);
    });
    return b;
  }));

  els.b6Stops.replaceChildren(...SIM_MODEL.b6Stops.map((st, idx) => {
    const b = el("button", "gc-stop-btn", st.label); b.type = "button";
    b.addEventListener("click", () => { state.b6Index = idx; els.b6Slider.value = String(idx); renderSimulator(); if (!state.flowPlaying) drawFlowFrame(0); });
    return b;
  }));

  els.actionGrid.replaceChildren(...ACTION_CARDS.map((item, idx) => {
    const card = el("article", idx === 0 ? "gc-action-card is-primary" : "gc-action-card");
    const head = el("div", "gc-action-head"); head.append(el("span", "gc-lever-tag", item.tag), el("span", "gc-lever-date", item.date));
    const note = el("div", "gc-action-note"); const nc = el("button", "gc-src-chip", SOURCES[item.voteSourceId].chip); nc.type = "button"; nc.addEventListener("click", () => openDrawer(item.voteSourceId)); note.append(el("span", "", item.voteNote), nc);
    const links = el("div", "gc-action-links"); const a = el("a", "gc-link-btn", item.linkLabel); a.href = item.linkUrl; a.target = "_blank"; a.rel = "noopener noreferrer"; const sb = el("button", "gc-src-chip", SOURCES[item.sourceId].chip); sb.type = "button"; sb.addEventListener("click", () => openDrawer(item.sourceId)); links.append(a, sb);
    card.append(head, el("h3", "", item.title), el("p", "", item.body), note, links); return card;
  }));

  els.windSlider.addEventListener("input", () => { state.windGw = Number(els.windSlider.value); renderSimulator(); if (!state.flowPlaying) drawFlowFrame(0); });
  els.b6Slider.addEventListener("input", () => { state.b6Index = Number(els.b6Slider.value); renderSimulator(); if (!state.flowPlaying) drawFlowFrame(0); });
  document.querySelectorAll('input[name="market-model"]').forEach((r) => r.addEventListener("change", () => { if (r.checked) { state.marketModel = r.value; renderSimulator(); if (!state.flowPlaying) drawFlowFrame(0); } }));
  els.motionToggle.setAttribute("aria-pressed", String(state.flowPlaying));
  els.motionToggle.textContent = state.flowPlaying ? "Pause flow" : "Play flow";
  els.motionToggle.addEventListener("click", () => { state.flowPlaying = !state.flowPlaying; els.motionToggle.setAttribute("aria-pressed", String(state.flowPlaying)); els.motionToggle.textContent = state.flowPlaying ? "Pause flow" : "Play flow"; if (state.flowPlaying && !animFrameId) { lastTick = 0; animFrameId = requestAnimationFrame(animate); } });
  els.timelineTicks.replaceChildren(...TIMELINE.map((it, idx) => { const b = el("button", "gc-tick-btn", it.shortLabel); b.type = "button"; b.addEventListener("click", () => selectTimeline(idx)); return b; }));
  els.sourceList.replaceChildren(...Object.values(SOURCES).map((src) => { const li = el("li"), b = el("button", "gc-source-row"); b.type = "button"; const l = el("span", "gc-source-row-left"); l.append(el("span", "gc-src-chip", src.chip), el("span", "gc-source-row-title", src.title)); b.append(l, el("span", "gc-source-row-date", src.date)); b.addEventListener("click", () => openDrawer(src.id)); li.appendChild(b); return li; }));
  document.querySelectorAll("[data-source-id]").forEach((n) => n.addEventListener("click", () => openDrawer(n.dataset.sourceId)));
  els.telemetryRefresh.addEventListener("click", fetchTelemetry);
  els.drawerClose.addEventListener("click", () => els.drawer.close());
  els.copyCitationBtn.addEventListener("click", async () => { if (!activeSource) return; try { await navigator.clipboard.writeText(activeSource.citation); els.copyStatus.textContent = `Copied ${activeSource.chip} citation.`; } catch { els.copyStatus.textContent = "Select the citation text above to copy."; } });
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    let out = false;
    const isOut = (e) => { const r = els.drawer.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    els.drawer.addEventListener("pointerdown", (e) => { out = isOut(e); });
    els.drawer.addEventListener("pointerup", (e) => { if (out && isOut(e)) els.drawer.close(); });
  }

  window.addEventListener("wh:themechange", () => { renderTimelineChart(); if (!state.flowPlaying) drawFlowFrame(0); });
  buildMapSvg(); initParticles(); resizeCanvas();
  window.addEventListener("resize", () => { resizeCanvas(); if (!state.flowPlaying) drawFlowFrame(0); });
  renderSimulator(); selectTimeline(state.timelineIndex); renderTelemetry(FALLBACK_GRID_TELEMETRY); fetchTelemetry();
  if (state.flowPlaying) animFrameId = requestAnimationFrame(animate); else drawFlowFrame(0);
}
init();
