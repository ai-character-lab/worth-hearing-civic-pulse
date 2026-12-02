const state = {
  data: null,
  view: "radar",
  topic: "All Topics",
  query: "",
};

const BILL_STAGES = ["1R", "2R", "Comm", "Rep", "3R", "Assent"];

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtNum(n) {
  return new Intl.NumberFormat("en-GB").format(Number(n || 0));
}

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2600);
}

function buildResearchBrief(item) {
  const dateStr = fmtDate(item.date || item.lastUpdate || item.updatedAt);
  if (item.kind === "bill") {
    return [
      `WORTH HEARING — RESEARCH BRIEF STARTER`,
      `Type: UK Parliament Bill (${item.house}, ${item.stage})`,
      `Title: ${item.title}`,
      `Official Page: ${item.url}`,
      `Bills API Publications: https://bills-api.parliament.uk/api/v1/Bills/${item.id}/Publications`,
      `Last Updated: ${dateStr}`,
      ``,
      `Deep Research / NotebookLM Prompt:`,
      `Produce a balanced, non-partisan, clause-cited Worth Hearing brief on "${item.title}" using official UK Parliament Bill text, Explanatory Notes, and House of Commons/Lords Library briefings. Highlight what changes in law, cross-party consensus, key amendments, and 3 verified facts for a 45-second explainer.`,
    ].join("\n");
  }
  if (item.kind === "commons_division" || item.kind === "lords_division") {
    const labelA = item.kind === "lords_division" ? "Content" : "Aye";
    const labelB = item.kind === "lords_division" ? "Not Content" : "No";
    return [
      `WORTH HEARING — RESEARCH BRIEF STARTER`,
      `Type: House of ${item.house} Division #${item.number} (${dateStr})`,
      `Motion: ${item.title}`,
      `Result: ${item.aye} ${labelA} vs ${item.no} ${labelB} (Margin: ${item.margin})`,
      `Official Vote Record: ${item.url}`,
      ``,
      `Deep Research Prompt:`,
      `Fact-check the Westminster debate around "${item.title}" (${item.house} Division #${item.number}, ${dateStr}). Summarise the Government position, Opposition/Crossbench arguments, and primary-source figures from Hansard, OBR/ONS, or Parliamentary Library briefings.`,
    ].join("\n");
  }
  return [
    `WORTH HEARING — RESEARCH BRIEF STARTER`,
    `Type: UK Parliament Petition (${fmtNum(item.signatures)} signatures)`,
    `Title: ${item.title}`,
    `Official Petition: ${item.url}`,
    `Closes: ${fmtDate(item.closingDate)}`,
    ``,
    `Deep Research Prompt:`,
    `Investigate the policy context behind UK Parliament Petition #${item.id} ("${item.title}", ${fmtNum(item.signatures)} signatures). Cite official UK Government responses, Commons Library briefings, and primary ONS/OBR data for a balanced 45-second Worth Hearing explainer.`,
  ].join("\n");
}

function renderKpis(data) {
  const k = data.kpis || {};
  const topPet = k.topPetition;
  const closeDiv = k.closestCommons;
  const grid = document.getElementById("kpiGrid");

  grid.innerHTML = `
    <article class="kpi-card">
      <div class="kpi-label">Top Open Petition</div>
      <div class="kpi-val teal">${topPet ? fmtNum(topPet.signatures) : "—"}</div>
      <div class="kpi-sub">${topPet ? esc(topPet.title) : "No open petitions loaded"} (${k.topPetition?.over100kCount ?? 0} above 100k debate threshold)</div>
    </article>
    <article class="kpi-card">
      <div class="kpi-label">Closest Commons Margin</div>
      <div class="kpi-val ${closeDiv && closeDiv.margin <= 35 ? "coral" : ""}">${closeDiv ? `±${fmtNum(closeDiv.margin)}` : "—"}</div>
      <div class="kpi-sub">${closeDiv ? `${esc(closeDiv.title)} (${closeDiv.aye} Aye / ${closeDiv.no} No)` : "No recent divisions"}</div>
    </article>
    <article class="kpi-card">
      <div class="kpi-label">Lords Gov Defeats</div>
      <div class="kpi-val ${k.lordsDefeats > 0 ? "coral" : "teal"}">${fmtNum(k.lordsDefeats)} <span style="font-size:0.9rem;color:var(--muted)">/ ${fmtNum(k.lordsChecked)}</span></div>
      <div class="kpi-sub">Government defeats across the latest ${fmtNum(k.lordsChecked)} House of Lords divisions</div>
    </article>
    <article class="kpi-card">
      <div class="kpi-label">Bills Sitting (Next 7d)</div>
      <div class="kpi-val teal">${fmtNum(k.upcomingBills7d)} <span style="font-size:0.9rem;color:var(--muted)">/ ${fmtNum(k.billsTracked)}</span></div>
      <div class="kpi-sub">Recently updated Bills with a scheduled Commons or Lords sitting within 7 days</div>
    </article>
  `;
}

function renderTopics(topics) {
  const wrap = document.getElementById("topicPills");
  wrap.innerHTML = topics
    .map(
      (t) =>
        `<button class="pill ${state.topic === t ? "active" : ""}" type="button" data-topic="${esc(t)}">${esc(t)}</button>`
    )
    .join("");
}

function renderDivisionCard(item, idx) {
  const isLords = item.kind === "lords_division";
  const ayeLabel = isLords ? "Content" : "Aye";
  const noLabel = isLords ? "Not Content" : "No";
  const ayePct = item.total > 0 ? (item.aye / item.total) * 100 : 50;
  const noPct = 100 - ayePct;

  const tellersHtml = [...(item.ayeTellers || []).slice(0, 1), ...(item.noTellers || []).slice(0, 1)]
    .map(
      (t) =>
        `<span><i class="party-dot" style="background:${esc(t.colour)}"></i>${esc(t.name)} (${esc(t.abbr || t.party)})</span>`
    )
    .join("");

  return `
    <article class="card">
      <div class="card-top">
        <div class="badges">
          <span class="badge ${isLords ? "" : "teal"}">${esc(item.house)} #${esc(item.number)}</span>
          ${item.govDefeat ? `<span class="badge coral">Gov Defeat</span>` : ""}
          ${item.isClose ? `<span class="badge coral">Close Margin</span>` : ""}
          ${(item.topics || []).map((t) => `<span class="badge">${esc(t)}</span>`).join("")}
        </div>
        <span class="score-chip">Signal ${item.score}</span>
      </div>

      <h3><a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.title)}</a></h3>
      ${item.summary ? `<p class="card-desc">${esc(item.summary)}</p>` : ""}

      <div class="split-wrap">
        <div class="split-numbers">
          <span class="aye">${ayeLabel}: ${fmtNum(item.aye)}</span>
          <span>Margin ${fmtNum(item.margin)} (${item.marginPct}%)</span>
          <span class="no">${noLabel}: ${fmtNum(item.no)}</span>
        </div>
        <div class="split-bar" aria-label="${ayeLabel} ${item.aye} versus ${noLabel} ${item.no}">
          <div class="aye-seg" style="width:${ayePct.toFixed(1)}%"></div>
          <div class="no-seg" style="width:${noPct.toFixed(1)}%"></div>
        </div>
        ${tellersHtml ? `<div class="tellers">${tellersHtml}</div>` : ""}
      </div>

      <div class="card-foot">
        <span class="card-meta">${fmtDate(item.date)} · ${fmtNum(item.total)} votes</span>
        <div class="card-actions">
          <button class="btn btn-sm btn-ghost" data-copy-idx="${idx}" type="button">Copy Brief</button>
          <a class="btn btn-sm" href="${esc(item.url)}" target="_blank" rel="noopener">Vote Record ↗</a>
        </div>
      </div>
    </article>
  `;
}

function renderBillCard(item, idx) {
  const steps = BILL_STAGES.map((lbl, i) => {
    const cls = i < item.stageIndex ? "done" : i === item.stageIndex ? "current" : "";
    return `<div class="step ${cls}"><div class="step-bar"></div><div class="step-lbl">${lbl}</div></div>`;
  }).join("");

  const sittingBadge =
    item.daysToSitting !== null && item.daysToSitting >= 0 && item.daysToSitting <= 7
      ? `<span class="badge coral">Sitting in ${item.daysToSitting}d</span>`
      : "";

  return `
    <article class="card">
      <div class="card-top">
        <div class="badges">
          <span class="badge teal">Bill · ${esc(item.house)}</span>
          <span class="badge">${esc(item.stage)}</span>
          ${sittingBadge}
          ${(item.topics || []).map((t) => `<span class="badge">${esc(t)}</span>`).join("")}
        </div>
        <span class="score-chip">Signal ${item.score}</span>
      </div>

      <h3><a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.title)}</a></h3>

      <div class="stepper" aria-label="Bill legislative stage">${steps}</div>

      <div class="card-foot">
        <span class="card-meta">Updated ${fmtDate(item.lastUpdate)}${item.nextSitting ? ` · Next: ${fmtDate(item.nextSitting)}` : ""}</span>
        <div class="card-actions">
          <button class="btn btn-sm btn-ghost" data-bill-pubs="${item.id}" data-bill-title="${esc(item.title)}" type="button">NotebookLM PDFs</button>
          <button class="btn btn-sm btn-ghost" data-copy-idx="${idx}" type="button">Copy Brief</button>
        </div>
      </div>
    </article>
  `;
}

function renderPetitionCard(item, idx) {
  const thresholdBadge = item.hasDebateThreshold
    ? `<span class="badge coral">100k+ Debate Threshold</span>`
    : item.hasResponseThreshold
    ? `<span class="badge teal">10k+ Gov Response</span>`
    : `<span class="badge">Open Petition</span>`;

  return `
    <article class="card">
      <div class="card-top">
        <div class="badges">
          ${thresholdBadge}
          ${item.daysLeft !== null && item.daysLeft <= 14 ? `<span class="badge coral">${item.daysLeft}d left</span>` : ""}
          ${(item.topics || []).map((t) => `<span class="badge">${esc(t)}</span>`).join("")}
        </div>
        <span class="score-chip">Signal ${item.score}</span>
      </div>

      <h3><a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.title)}</a></h3>
      ${item.background ? `<p class="card-desc">${esc(item.background)}</p>` : ""}

      <div class="meter-row">
        <div class="meter-head">
          <span class="sig-count">${fmtNum(item.signatures)} <span style="font-size:12px;color:var(--muted)">signatures</span></span>
          <span style="font-size:11.5px;color:var(--muted)">${item.pctOf100k}% of 100k debate mark</span>
        </div>
        <div class="meter-track"><div class="meter-fill" style="width:${item.pctOf100k}%"></div></div>
      </div>

      <div class="card-foot">
        <span class="card-meta">Closes ${fmtDate(item.closingDate)} · #${esc(item.id)}</span>
        <div class="card-actions">
          <button class="btn btn-sm btn-ghost" data-copy-idx="${idx}" type="button">Copy Brief</button>
          <a class="btn btn-sm" href="${esc(item.url)}" target="_blank" rel="noopener">Petition ↗</a>
        </div>
      </div>
    </article>
  `;
}

let currentRenderedItems = [];

function getActiveList() {
  const d = state.data;
  if (!d) return [];
  let list = [];
  if (state.view === "radar") list = d.radar || [];
  else if (state.view === "commons") list = d.commonsDivisions || [];
  else if (state.view === "lords") list = d.lordsDivisions || [];
  else if (state.view === "bills") list = d.bills || [];
  else if (state.view === "petitions") list = d.petitions || [];

  const q = state.query.trim().toLowerCase();
  return list.filter((item) => {
    if (state.topic !== "All Topics" && !(item.topics || []).includes(state.topic)) {
      return false;
    }
    if (!q) return true;
    const hay = `${item.title || ""} ${item.summary || ""} ${item.background || ""} ${(item.topics || []).join(" ")} ${item.house || ""}`.toLowerCase();
    return hay.includes(q);
  });
}

function renderFeed() {
  const items = getActiveList();
  currentRenderedItems = items;
  document.getElementById("resultsCount").textContent = `Showing ${items.length} live ${state.view === "radar" ? "high-signal items" : "records"}${state.topic !== "All Topics" ? ` in ${state.topic}` : ""}`;

  const grid = document.getElementById("feedGrid");
  if (items.length === 0) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1"><p class="card-desc">No Parliament records match your current filter. Try resetting the topic pill or search box.</p></div>`;
    return;
  }

  grid.innerHTML = items
    .map((item, idx) => {
      if (item.kind === "bill") return renderBillCard(item, idx);
      if (item.kind === "petition") return renderPetitionCard(item, idx);
      return renderDivisionCard(item, idx);
    })
    .join("");
}

async function openBillPublications(billId, title) {
  const modal = document.getElementById("pubModal");
  const titleEl = document.getElementById("pubModalTitle");
  const bodyEl = document.getElementById("pubModalBody");
  titleEl.textContent = title;
  bodyEl.innerHTML = `<p class="card-desc">Fetching official UK Parliament PDFs for Bill #${esc(billId)}…</p>`;
  modal.classList.remove("hidden");

  try {
    const res = await fetch(`/api/bill/${encodeURIComponent(billId)}/publications`);
    const data = await res.json();
    const pubs = data.publications || [];
    if (!pubs.length) {
      bodyEl.innerHTML = `<p class="card-desc">No downloadable publications are listed yet for this Bill.</p>`;
      return;
    }
    bodyEl.innerHTML = pubs
      .map(
        (p) => `
        <div class="pub-item">
          <div><strong>${esc(p.title)}</strong> <span class="badge">${esc(p.type)}</span></div>
          <div class="card-meta">${fmtDate(p.date)}</div>
          <div class="pub-files">
            ${(p.files || [])
              .map(
                (f) =>
                  `<a class="btn btn-sm btn-teal" href="${esc(f.downloadUrl)}" target="_blank" rel="noopener">${esc(f.filename || "Download PDF")} ↗</a>`
              )
              .join("")}
          </div>
        </div>`
      )
      .join("");
  } catch (err) {
    bodyEl.innerHTML = `<p class="card-desc">Could not load publications: ${esc(err.message)}</p>`;
  }
}

async function loadPulse(refresh = false) {
  const statusEl = document.getElementById("updatedLabel");
  const errEl = document.getElementById("errorBanner");
  statusEl.textContent = refresh ? "Refreshing Westminster APIs…" : "Syncing Westminster APIs…";

  try {
    const res = await fetch(refresh ? "/api/pulse?refresh=1" : "/api/pulse");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.data = data;

    const ts = new Date(data.generatedAt);
    const timeStr = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "UTC",
    }).format(ts);
    statusEl.textContent = `Live · ${timeStr} UTC`;

    if (data.errors && data.errors.length > 0) {
      errEl.textContent = `Partial feed warning: ${data.errors.join(" · ")}`;
      errEl.classList.remove("hidden");
    } else {
      errEl.classList.add("hidden");
    }

    renderKpis(data);
    renderTopics(data.topics || ["All Topics"]);
    renderFeed();
    if (refresh) showToast("Synced live UK Parliament data");
  } catch (err) {
    statusEl.textContent = "Offline / Retry";
    errEl.textContent = `Unable to fetch live Parliament data: ${err.message}`;
    errEl.classList.remove("hidden");
  }
}

// Event delegation
document.getElementById("viewTabs").addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (!btn) return;
  state.view = btn.dataset.view;
  document.querySelectorAll(".tab").forEach((t) => {
    const active = t === btn;
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", String(active));
  });
  renderFeed();
});

document.getElementById("topicPills").addEventListener("click", (e) => {
  const btn = e.target.closest(".pill");
  if (!btn) return;
  state.topic = btn.dataset.topic;
  renderTopics(state.data?.topics || ["All Topics"]);
  renderFeed();
});

document.getElementById("searchInput").addEventListener("input", (e) => {
  state.query = e.target.value;
  renderFeed();
});

document.getElementById("refreshBtn").addEventListener("click", () => loadPulse(true));

document.getElementById("themeToggle").addEventListener("click", (e) => {
  const html = document.documentElement;
  const next = html.dataset.theme === "paper" ? "slate" : "paper";
  html.dataset.theme = next;
  e.target.textContent = next === "paper" ? "Slate Mode" : "Paper Mode";
});

document.getElementById("feedGrid").addEventListener("click", async (e) => {
  const copyBtn = e.target.closest("[data-copy-idx]");
  if (copyBtn) {
    const item = currentRenderedItems[Number(copyBtn.dataset.copyIdx)];
    if (item) {
      const brief = buildResearchBrief(item);
      try {
        await navigator.clipboard.writeText(brief);
        showToast("Copied Worth Hearing research brief");
      } catch {
        showToast("Brief ready (clipboard blocked)");
      }
    }
    return;
  }

  const pubBtn = e.target.closest("[data-bill-pubs]");
  if (pubBtn) {
    openBillPublications(pubBtn.dataset.billPubs, pubBtn.dataset.billTitle);
  }
});

document.getElementById("pubModalClose").addEventListener("click", () => {
  document.getElementById("pubModal").classList.add("hidden");
});

document.getElementById("pubModal").addEventListener("click", (e) => {
  if (e.target.id === "pubModal") {
    document.getElementById("pubModal").classList.add("hidden");
  }
});

const aboutModal = document.getElementById("aboutModal");
function openAbout() { aboutModal.classList.remove("hidden"); }
function closeAbout() { aboutModal.classList.add("hidden"); }
document.getElementById("aboutBtn").addEventListener("click", openAbout);
document.getElementById("footerAboutBtn").addEventListener("click", openAbout);
document.getElementById("aboutModalClose").addEventListener("click", closeAbout);
aboutModal.addEventListener("click", (e) => {
  if (e.target.id === "aboutModal") closeAbout();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeAbout();
    document.getElementById("pubModal").classList.add("hidden");
  }
});

loadPulse(false);
