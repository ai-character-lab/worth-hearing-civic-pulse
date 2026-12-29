(function () {
  let allMps = [];
  let cabinetList = [];
  let showAllCabinet = false;
  let ipsaById = new Map();
  let ipsaYear = "";
  let mpSlugs = {};

  const tabBtns = document.querySelectorAll("#cabTabs .tab");
  const panels = {
    tube: document.getElementById("panel-tube"),
    directory: document.getElementById("panel-directory"),
    compare: document.getElementById("panel-compare"),
  };
  const dossierSlot = document.getElementById("dossierSlot");
  const videoModalSlot = document.getElementById("videoModalSlot");
  const videoGrid = document.getElementById("videoGrid");
  const quickSearch = document.getElementById("mpQuickSearch");
  const tubeSvgContainer = document.getElementById("tubeSvgContainer");
  const cabinetCards = document.getElementById("cabinetCards");
  const cabinetCountLabel = document.getElementById("cabinetCountLabel");
  const cabinetExpandWrap = document.getElementById("cabinetExpandWrap");
  const dirSummary = document.getElementById("dirSummary");
  const mpDirectoryGrid = document.getElementById("mpDirectoryGrid");
  const cmpSelectA = document.getElementById("cmpSelectA");
  const cmpSelectB = document.getElementById("cmpSelectB");
  const cmpRunBtn = document.getElementById("cmpRunBtn");
  const cmpResults = document.getElementById("cmpResults");

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function switchTab(name) {
    tabBtns.forEach((b) => {
      const active = b.dataset.tab === name;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    Object.entries(panels).forEach(([k, el]) => {
      if (el) el.classList.toggle("hidden", k !== name);
    });
  }
  tabBtns.forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  function classifyLine(role) {
    const r = String(role || "").toLowerCase();
    if (/prime minister|chancellor|treasury|cabinet office|leader of the|deputy/.test(r)) return 0;
    if (/home|foreign|defence|justice|attorney|security|lord chancellor/.test(r)) return 1;
    if (/health|education|work and pensions|housing|communities|culture/.test(r)) return 2;
    return 3;
  }

  function renderTubeMap(ministers) {
    const LINES = [
      { name: "CORE & ECONOMY", color: "#E11D48", y: 74, items: [] },
      { name: "SECURITY & JUSTICE", color: "#2563EB", y: 158, items: [] },
      { name: "PUBLIC SERVICES", color: "#10B981", y: 242, items: [] },
      { name: "INFRASTRUCTURE & NATIONS", color: "#F59E0B", y: 326, items: [] },
    ];
    for (const m of ministers.slice(0, 24)) {
      const idx = classifyLine(m.role);
      if (LINES[idx].items.length < 6) LINES[idx].items.push(m);
    }

    const W = 1080;
    const H = 390;
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:1080px;height:auto;display:block;" role="img" aria-label="Current UK Government Cabinet Schematic Tube Map">`;
    LINES.forEach((line) => {
      svg += `<text x="14" y="${line.y - 24}" fill="${line.color}" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="700" letter-spacing="1">${esc(line.name)}</text>`;
      if (!line.items.length) return;
      const startX = 72;
      const step = line.items.length > 1 ? Math.min(182, (W - 140) / (line.items.length - 1)) : 0;
      const endX = startX + step * (line.items.length - 1);
      svg += `<line x1="${startX}" y1="${line.y}" x2="${Math.max(startX + 40, endX)}" y2="${line.y}" stroke="${line.color}" stroke-width="6" stroke-linecap="round" opacity="0.9"/>`;

      line.items.forEach((m, idx) => {
        const cx = startX + idx * step;
        const shortPost = String(m.shortRole || m.role)
          .replace(/^The\s+/i, "")
          .replace(/Secretary of State for\s+/i, "")
          .replace(/Minister for\s+/i, "")
          .slice(0, 22);
        svg += `<g class="tube-station" data-mp-id="${m.id}">`;
        svg += `<circle cx="${cx}" cy="${line.y}" r="11" fill="var(--surface, #171A22)" stroke="${line.color}" stroke-width="4"/>`;
        svg += `<circle cx="${cx}" cy="${line.y}" r="4" fill="var(--text, #FFFFFF)"/>`;
        svg += `<text x="${cx}" y="${line.y + 26}" text-anchor="middle" fill="var(--text, #F8FAFC)" font-family="Inter, sans-serif" font-size="12" font-weight="700">${esc(m.name.slice(0, 20))}</text>`;
        svg += `<text x="${cx}" y="${line.y + 42}" text-anchor="middle" fill="var(--muted, #94A3B8)" font-family="IBM Plex Mono, monospace" font-size="10">${esc(shortPost)}</text>`;
        svg += `</g>`;
      });
    });
    svg += `</svg>`;
    tubeSvgContainer.innerHTML = svg;
    tubeSvgContainer.querySelectorAll(".tube-station").forEach((el) => {
      el.addEventListener("click", () => loadMpDossier(el.getAttribute("data-mp-id")));
    });
  }

  function renderCabinetCards(ministers) {
    const INITIAL_LIMIT = 8;
    const visible = showAllCabinet ? ministers : ministers.slice(0, INITIAL_LIMIT);
    if (cabinetCountLabel) {
      cabinetCountLabel.textContent = showAllCabinet
        ? `Showing all ${ministers.length} Government posts`
        : `Showing ${visible.length} of ${ministers.length} Government posts`;
    }
    cabinetCards.innerHTML = visible
      .map(
        (m) => `
      <button type="button" class="cab-card" data-mp-id="${m.id}">
        <img class="cab-avatar" src="${esc(m.thumb)}" alt="" loading="lazy" />
        <div style="min-width:0;">
          <div class="cab-role">${esc(String(m.shortRole || m.role).replace(/^The\s+/i, "").slice(0, 32))}</div>
          <div class="cab-name">${esc(m.name)}</div>
          <div class="cab-seat">${esc(m.seat)} · ${esc(m.party)}</div>
        </div>
      </button>`
      )
      .join("");
    cabinetCards.querySelectorAll("[data-mp-id]").forEach((el) => {
      el.addEventListener("click", () => loadMpDossier(el.getAttribute("data-mp-id")));
    });

    if (cabinetExpandWrap) {
      if (ministers.length > INITIAL_LIMIT) {
        cabinetExpandWrap.innerHTML = `<button class="btn btn-ghost" id="toggleAllCabBtn" type="button">${
          showAllCabinet ? "Show fewer ministers ↑" : `Show all ${ministers.length} Cabinet &amp; Government ministers ↓`
        }</button>`;
        document.getElementById("toggleAllCabBtn")?.addEventListener("click", () => {
          showAllCabinet = !showAllCabinet;
          renderCabinetCards(cabinetList);
        });
      } else {
        cabinetExpandWrap.innerHTML = "";
      }
    }
  }

  function renderDirectory(filter = "") {
    const q = filter.trim().toLowerCase();
    const list = q
      ? allMps.filter((m) => `${m.name} ${m.seat} ${m.party} ${m.partyName}`.toLowerCase().includes(q))
      : allMps;
    dirSummary.textContent = `Showing ${Math.min(60, list.length)} of ${list.length} MPs (type a name, party, or constituency to filter)`;
    mpDirectoryGrid.innerHTML = list
      .slice(0, 60)
      .map(
        (m) => `
      <button type="button" class="cab-card" data-mp-id="${m.id}">
        <img class="cab-avatar" src="${esc(m.thumb)}" alt="" loading="lazy" style="border-color:${esc(m.partyColor)};" />
        <div style="min-width:0;">
          <div class="cab-role" style="color:${esc(m.partyColor)};">${esc(m.party)}</div>
          <div class="cab-name">${esc(m.name)}</div>
          <div class="cab-seat">${esc(m.seat)}</div>
        </div>
      </button>`
      )
      .join("");
    mpDirectoryGrid.querySelectorAll("[data-mp-id]").forEach((el) => {
      el.addEventListener("click", () => loadMpDossier(el.getAttribute("data-mp-id")));
    });
  }

  async function loadMpDossier(mpId) {
    if (!mpId) return;
    const renderBackdrop = (innerHtml) => {
      dossierSlot.innerHTML = `<div class="mp-modal-backdrop" id="mpModalBackdrop" role="dialog" aria-modal="true"><div class="mp-modal">${innerHtml}</div></div>`;
      const bd = document.getElementById("mpModalBackdrop");
      bd?.addEventListener("click", (e) => {
        if (e.target === bd) dossierSlot.innerHTML = "";
      });
    };
    renderBackdrop(`<div class="mp-modal-top"><strong style="font-family:'IBM Plex Mono',monospace;font-size:0.85rem;">LOADING PUBLIC RECORD…</strong><button class="btn btn-ghost" id="closeDossierBtn" type="button">✕</button></div><div class="mp-modal-body">Fetching live UK Parliament receipts for MP #${esc(mpId)}…</div>`);
    document.getElementById("closeDossierBtn")?.addEventListener("click", () => { dossierSlot.innerHTML = ""; });

    try {
      const res = await fetch(`/api/mp/${encodeURIComponent(mpId)}`);
      const d = await res.json();
      if (d.error) throw new Error(d.error);

      const cabEntry = cabinetList.find((c) => String(c.id) === String(d.id));
      const roleLine = cabEntry ? cabEntry.role : `Member of Parliament for ${d.seat}`;
      const majNum = d.election?.majority != null ? `+${d.election.majority.toLocaleString("en-GB")}` : "--";
      const turnPct = d.election?.turnoutPct != null ? `${d.election.turnoutPct}%` : "--";
      const totalVotesRec = (d.votes || []).length;
      const ayeRec = (d.votes || []).filter((v) => v.aye).length;

      const elecBars = (d.election?.candidates || [])
        .map(
          (c) => `
        <div class="elec-row">
          <span class="elec-pill" style="background:${esc(c.color)};">${esc(c.party.slice(0, 5))}</span>
          <div class="elec-track"><div class="elec-fill" style="width:${Math.min(100, c.pct)}%;background:${esc(c.color)};"></div></div>
          <span style="text-align:right;font-family:'IBM Plex Mono',monospace;font-size:0.78rem;"><strong>${c.pct}%</strong> <span style="opacity:.7;">(${c.votes.toLocaleString("en-GB")})</span></span>
        </div>`
        )
        .join("");

      const votesHtml = (d.votes || []).length
        ? d.votes
            .map(
              (v) => `
          <div class="vote-row">
            <span class="${v.aye ? "pill-aye" : "pill-no"}" style="min-width:44px;text-align:center;">${v.aye ? "AYE" : "NO"}</span>
            <span style="flex:1;"><strong>${esc(v.title)}</strong><div style="font-size:0.74rem;opacity:0.65;">${esc(v.date)} · Commons ${v.ayeCount}-${v.noCount} · Div #${v.id}</div></span>
          </div>`
            )
            .join("")
        : `<p style="opacity:.75;font-size:0.86rem;">No recent Commons division votes recorded.</p>`;

      const intHtml = (d.interests?.items || []).length
        ? d.interests.items
            .map((i) => `<div class="vote-row"><span><strong style="color:#4EA8A2;">${esc(i.category)}:</strong> ${esc(i.summary.slice(0, 180))}</span></div>`)
            .join("")
        : `<p style="opacity:.75;font-size:0.86rem;">No registered financial interests returned.</p>`;

      const ipsa = ipsaById.get(String(d.id)) || null;
      const fmtGbp = (n) => `£${Math.round(Number(n) || 0).toLocaleString("en-GB")}`;
      let ipsaHtml = `<p style="opacity:.75;font-size:0.86rem;">No IPSA business-cost summary matched for this Member (e.g. recent by-election MP).</p>`;
      if (ipsa) {
        const cats = [
          { lbl: "Staff", val: ipsa.staff, cap: ipsa.staff_cap, col: "#38BDF8" },
          { lbl: "Office", val: ipsa.office, cap: ipsa.office_cap, col: "#A78BFA" },
          { lbl: "Accom", val: ipsa.accom, cap: ipsa.accom_cap, col: "#F59E0B" },
          { lbl: "Travel", val: ipsa.travel, cap: Math.max(ipsa.travel || 0, 20000), col: "#34D399" },
        ];
        const bars = cats
          .map((c) => {
            const pct = c.cap > 0 ? Math.min(100, (c.val / c.cap) * 100) : 0;
            return `<div class="elec-row"><span class="elec-pill" style="background:${c.col};color:#070B10;">${c.lbl}</span><div class="elec-track"><div class="elec-fill" style="width:${pct.toFixed(1)}%;background:${c.col};"></div></div><span style="text-align:right;font-family:'IBM Plex Mono',monospace;font-size:0.78rem;"><strong>${fmtGbp(c.val)}</strong></span></div>`;
          })
          .join("");
        const topLines = (ipsa.top || []).slice(0, 4).map(([k, v]) => `${esc(k)} (${fmtGbp(v)})`).join(" · ");
        ipsaHtml = `
          <div style="font-size:0.84rem;margin-bottom:10px;padding-left:10px;border-left:3px solid #38BDF8;">
            Total IPSA Business Costs (${esc(ipsaYear || "Latest FY")}): <strong>${fmtGbp(ipsa.total)}</strong>${ipsa.london ? " · London Area MP" : " · Non-London MP"}
          </div>
          ${bars}
          ${topLines ? `<div style="font-size:0.76rem;opacity:0.78;margin-top:10px;">Top claim categories: ${topLines}</div>` : ""}`;
      }

      renderBackdrop(`
        <div class="mp-modal-top">
          <div style="font-family:'IBM Plex Mono',monospace;font-size:0.82rem;font-weight:700;letter-spacing:0.04em;">
            MP #${d.id} · ${esc(d.name.toUpperCase())} (${esc((d.party || "").toUpperCase())})
          </div>
          <button class="btn btn-ghost" id="closeDossierBtn" type="button" aria-label="Close">✕</button>
        </div>
        <div class="mp-modal-tabs">
          <button class="mp-modal-tab active" type="button" data-mtab="card">MP CARD &amp; VOTES</button>
          <button class="mp-modal-tab" type="button" data-mtab="receipts">EXPENSES &amp; FINANCIAL INTERESTS</button>
          ${mpSlugs[String(d.id)] ? `<a class="mp-modal-tab" href="/mp/${esc(mpSlugs[String(d.id)])}/" style="margin-left:auto;text-decoration:none;">PERMALINK PAGE →</a>` : `<a class="mp-modal-tab" href="https://members.parliament.uk/member/${d.id}/contact" target="_blank" rel="noopener" style="margin-left:auto;text-decoration:none;">PARLIAMENT PROFILE ↗</a>`}
          ${mpSlugs[String(d.id)] ? `<a class="mp-modal-tab" href="https://members.parliament.uk/member/${d.id}/contact" target="_blank" rel="noopener" style="text-decoration:none;">PARLIAMENT ↗</a>` : ""}
        </div>
        <div class="mp-modal-body">
          <div id="mtab-card">
            <div class="scout-card" style="background:linear-gradient(135deg, ${esc(d.partyColor || "#1E293B")} 0%, #0F172A 100%);margin-bottom:14px;">
              <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;">
                <img class="cab-avatar" style="width:74px;height:74px;border:3px solid rgba(255,255,255,0.85);" src="${esc(d.thumb)}" alt="" />
                <div style="flex:1;min-width:200px;">
                  <div style="font-family:'IBM Plex Mono',monospace;font-size:0.72rem;font-weight:700;color:#FDE68A;letter-spacing:0.06em;">${esc((d.seat || "").toUpperCase())} · ${esc((d.party || "").toUpperCase())}</div>
                  <h2 style="margin:3px 0;font-size:1.55rem;color:#FFFFFF;">${esc(d.name)} MP</h2>
                  <div style="font-size:0.88rem;color:rgba(255,255,255,0.88);">${esc(roleLine)}</div>
                </div>
              </div>
              <div class="scout-stat-grid">
                <div class="scout-stat">
                  <div class="scout-stat-k">2024 MAJORITY</div>
                  <div class="scout-stat-v">${esc(majNum)}</div>
                  <div class="scout-stat-s">${d.election?.runnerUp ? `Runner-up: ${esc(d.election.runnerUp)}` : "Official Parliament result"}</div>
                </div>
                <div class="scout-stat">
                  <div class="scout-stat-k">TURNOUT</div>
                  <div class="scout-stat-v">${esc(turnPct)}</div>
                  <div class="scout-stat-s">${d.election?.turnout ? `${d.election.turnout.toLocaleString("en-GB")} votes cast` : "Constituency turnout"}</div>
                </div>
                <div class="scout-stat">
                  <div class="scout-stat-k">IPSA BUSINESS COSTS</div>
                  <div class="scout-stat-v">${ipsa ? fmtGbp(ipsa.total) : "--"}</div>
                  <div class="scout-stat-s">${ipsa ? `${esc(ipsaYear || "Latest FY")} · Staff, office & travel` : "Recent / unmatched MP"}</div>
                </div>
                <div class="scout-stat">
                  <div class="scout-stat-k">FINANCIAL INTERESTS</div>
                  <div class="scout-stat-v">${d.interests?.total ?? 0}</div>
                  <div class="scout-stat-s">Declared on Parliament Register</div>
                </div>
              </div>
            </div>
            ${elecBars ? `<div class="receipt-panel"><div class="receipt-kicker">01 // ${esc((d.election?.title || "2024 GENERAL ELECTION").toUpperCase())} · ${esc((d.seat || "").toUpperCase())}</div><div style="font-size:0.82rem;margin-bottom:10px;padding-left:10px;border-left:3px solid #F59E0B;">Majority: <strong>${esc(majNum)}</strong>${d.election?.runnerUp ? ` · Runner-up: <strong>${esc(d.election.runnerUp)}</strong>` : ""} · Turnout: <strong>${esc(turnPct)}</strong></div>${elecBars}</div>` : ""}
            <div class="receipt-panel">
              <div class="receipt-kicker">02 // COMMONS VOTING RECORD · LIVE</div>
              ${votesHtml}
            </div>
          </div>
          <div id="mtab-receipts" class="hidden">
            <div class="receipt-panel">
              <div class="receipt-kicker">01 // IPSA MP BUSINESS COSTS &amp; EXPENSES (${esc(ipsaYear || "OFFICIAL IPSA")})</div>
              ${ipsaHtml}
            </div>
            <div class="receipt-panel">
              <div class="receipt-kicker">02 // REGISTER OF FINANCIAL INTERESTS (${d.interests?.total ?? 0} TOTAL)</div>
              ${intHtml}
            </div>
          </div>
        </div>`);

      const setModalTab = (tab) => {
        document.querySelectorAll(".mp-modal-tab[data-mtab]").forEach((b) => b.classList.toggle("active", b.dataset.mtab === tab));
        document.getElementById("mtab-card")?.classList.toggle("hidden", tab !== "card");
        document.getElementById("mtab-receipts")?.classList.toggle("hidden", tab !== "receipts");
      };
      document.querySelectorAll(".mp-modal-tab[data-mtab]").forEach((b) => b.addEventListener("click", () => setModalTab(b.dataset.mtab)));
      document.getElementById("closeDossierBtn")?.addEventListener("click", () => { dossierSlot.innerHTML = ""; });
    } catch (err) {
      renderBackdrop(`<div class="mp-modal-top"><strong>Error</strong><button class="btn btn-ghost" id="closeDossierBtn" type="button">✕</button></div><div class="mp-modal-body">Could not load MP dossier: ${esc(err.message)}</div>`);
      document.getElementById("closeDossierBtn")?.addEventListener("click", () => { dossierSlot.innerHTML = ""; });
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (dossierSlot && dossierSlot.innerHTML) dossierSlot.innerHTML = "";
      if (videoModalSlot && videoModalSlot.innerHTML) videoModalSlot.innerHTML = "";
    }
  });

  function formatVideoDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(d);
  }

  function openVideoModal(video) {
    if (!videoModalSlot || !video?.id) return;
    const safeId = encodeURIComponent(video.id);
    videoModalSlot.innerHTML = `
      <div class="mp-modal-backdrop" id="whVideoBackdrop" role="dialog" aria-modal="true" aria-label="${esc(video.title)}">
        <div class="mp-modal" style="width:min(860px, 100%);">
          <div class="mp-modal-top">
            <div style="min-width:0;padding-right:12px;">
              <div class="eyebrow" style="color:#4EA8A2;">WORTH HEARING · ${video.isShort ? "YOUTUBE SHORT" : "YOUTUBE VIDEO"}</div>
              <strong style="font-size:0.95rem;color:#FFFFFF;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(video.title)}</strong>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-shrink:0;">
              <a class="btn btn-sm btn-teal" href="${esc(video.url)}" target="_blank" rel="noopener" style="text-decoration:none;">Open on YouTube ↗</a>
              <button class="btn btn-ghost" id="closeVideoModalBtn" type="button" style="color:#FFFFFF;">✕</button>
            </div>
          </div>
          <div class="video-modal-frame-wrap">
            <iframe
              src="https://www.youtube-nocookie.com/embed/${safeId}?autoplay=1&rel=0"
              title="${esc(video.title)}"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>
        </div>
      </div>`;
    const close = () => { videoModalSlot.innerHTML = ""; };
    document.getElementById("closeVideoModalBtn")?.addEventListener("click", close);
    document.getElementById("whVideoBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "whVideoBackdrop") close();
    });
  }

  async function loadVideos() {
    if (!videoGrid) return;
    try {
      const res = await fetch("/api/videos");
      const data = await res.json();
      const list = (data.videos || []).slice(0, 6);
      if (!list.length) {
        videoGrid.innerHTML = `<div class="cab-tube-wrap" style="grid-column:1/-1;margin:0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <span>Watch our latest UK Parliament clips and explainers on YouTube.</span>
          <a class="btn btn-teal" href="https://www.youtube.com/@worthhearing_official" target="_blank" rel="noopener" style="text-decoration:none;">Open @worthhearing_official ↗</a>
        </div>`;
        return;
      }
      videoGrid.innerHTML = list
        .map((v, idx) => {
          const dateStr = formatVideoDate(v.published);
          const viewsStr = typeof v.views === "number" && v.views > 0 ? `${v.views.toLocaleString("en-GB")} views` : "";
          const meta = [dateStr, viewsStr].filter(Boolean).join(" · ");
          return `
            <button type="button" class="video-card" data-video-idx="${idx}">
              <div class="video-thumb-wrap">
                <img src="${esc(v.thumb)}" alt="" loading="lazy" />
                <span class="video-format-pill${v.isShort ? " is-short" : ""}">${v.isShort ? "Short" : "Video"}</span>
                <span class="video-play-badge" aria-hidden="true"><span class="video-play-circle">▶</span></span>
              </div>
              <div class="video-body">
                <span class="video-title">${esc(v.title)}</span>
                ${meta ? `<span class="video-meta">${esc(meta)}</span>` : ""}
              </div>
            </button>`;
        })
        .join("");

      videoGrid.querySelectorAll("[data-video-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const v = list[Number(btn.getAttribute("data-video-idx"))];
          if (v) openVideoModal(v);
        });
      });
    } catch {
      videoGrid.innerHTML = `<div class="cab-tube-wrap" style="grid-column:1/-1;margin:0;">
        <a class="btn btn-teal" href="https://www.youtube.com/@worthhearing_official" target="_blank" rel="noopener" style="text-decoration:none;">Watch Worth Hearing on YouTube ↗</a>
      </div>`;
    }
  }

  async function runCompare(idA, idB) {
    if (!idA || !idB || idA === idB) {
      cmpResults.innerHTML = "Please choose two different MPs.";
      return;
    }
    const mpA = allMps.find((m) => String(m.id) === String(idA));
    const mpB = allMps.find((m) => String(m.id) === String(idB));
    cmpResults.innerHTML = "Comparing last 30 Commons divisions live…";
    try {
      const r = await fetch(`/api/compare?a=${encodeURIComponent(idA)}&b=${encodeURIComponent(idB)}`);
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      const nameA = mpA ? `${mpA.name} (${mpA.party})` : `MP #${idA}`;
      const nameB = mpB ? `${mpB.name} (${mpB.party})` : `MP #${idB}`;
      const rows = (d.shared || [])
        .map(
          (s) => `
          <div class="vote-row">
            <span><strong>${esc(s.title)}</strong> <small style="opacity:.65;">(${esc(s.date)})</small></span>
            <span style="display:flex;gap:6px;white-space:nowrap;">
              <span class="${s.aAye ? "pill-aye" : "pill-no"}">${s.aAye ? "AYE" : "NO"}</span>
              <span class="${s.bAye ? "pill-aye" : "pill-no"}">${s.bAye ? "AYE" : "NO"}</span>
            </span>
          </div>`
        )
        .join("");

      cmpResults.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">
          <div class="kpi-card"><div class="kpi-label">VOTING AGREEMENT</div><div class="kpi-val">${d.agreePct !== null ? `${d.agreePct}%` : "N/A"}</div><div style="font-size:0.8rem;opacity:0.75;">${d.agreedCount} of ${d.sharedCount} shared divisions</div></div>
          <div class="kpi-card"><div class="kpi-label">${esc(nameA)}</div><div class="kpi-val">${d.interestsA}</div><div style="font-size:0.8rem;opacity:0.75;">declared financial interests</div></div>
          <div class="kpi-card"><div class="kpi-label">${esc(nameB)}</div><div class="kpi-val">${d.interestsB}</div><div style="font-size:0.8rem;opacity:0.75;">declared financial interests</div></div>
        </div>
        <h3 style="margin:0 0 8px;font-size:0.95rem;">Shared Commons Divisions (${esc(mpA?.name || "A")} vs ${esc(mpB?.name || "B")})</h3>
        ${rows || "<p style='opacity:.75;'>No shared votes in the latest 30 divisions.</p>"}`;
    } catch (err) {
      cmpResults.innerHTML = `Comparison error: ${esc(err.message)}`;
    }
  }

  quickSearch?.addEventListener("input", (e) => {
    const val = e.target.value;
    if (val.trim().length > 0) switchTab("directory");
    renderDirectory(val);
  });

  cmpRunBtn?.addEventListener("click", () => runCompare(cmpSelectA.value, cmpSelectB.value));

  async function init() {
    const [cabRes, mpsRes, ipsaRes, slugRes] = await Promise.all([
      fetch("/api/cabinet").then((r) => r.json()).catch(() => ({ ministers: [] })),
      fetch("/cabinet/mps-index.json").then((r) => r.json()).catch(() => []),
      fetch("/cabinet/ipsa-costs.json").then((r) => r.json()).catch(() => null),
      fetch("/mp/slugs.json").then((r) => r.json()).catch(() => ({})),
    ]);
    cabinetList = cabRes.ministers || [];
    allMps = Array.isArray(mpsRes) ? mpsRes : [];
    mpSlugs = slugRes && typeof slugRes === "object" ? slugRes : {};
    if (ipsaRes?.mps) {
      ipsaYear = ipsaRes.financial_year || "";
      ipsaById = new Map(ipsaRes.mps.map((r) => [String(r.id), r]));
    }

    renderTubeMap(cabinetList);
    renderCabinetCards(cabinetList);
    renderDirectory("");

    const optsHtml = allMps
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((m) => `<option value="${m.id}">${esc(m.name)} (${esc(m.party)} — ${esc(m.seat)})</option>`)
      .join("");
    cmpSelectA.innerHTML = optsHtml;
    cmpSelectB.innerHTML = optsHtml;

    // Quick-try MP chips in hero
    document.querySelectorAll("[data-quick-mp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-quick-mp").toLowerCase();
        const found = allMps.find((m) => m.name.toLowerCase().includes(target));
        if (found) {
          loadMpDossier(found.id);
        } else {
          quickSearch.value = btn.getAttribute("data-quick-mp");
          switchTab("directory");
          renderDirectory(quickSearch.value);
        }
      });
    });

    // Deep-link handling for @LiveSignalUK QR codes (?mp=<id> or ?a=<id>&b=<id>)
    const params = new URLSearchParams(window.location.search);
    const mpParam = params.get("mp");
    const aParam = params.get("a");
    const bParam = params.get("b");
    if (aParam && bParam) {
      cmpSelectA.value = aParam;
      cmpSelectB.value = bParam;
      switchTab("compare");
      runCompare(aParam, bParam);
    } else if (mpParam) {
      loadMpDossier(mpParam);
    }

    loadVideos();
  }

  init();
})();
