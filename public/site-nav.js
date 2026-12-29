(function () {
  const STORAGE_KEY = "wh-theme";

  const NAV_ITEMS = [
    { key: "cabinet", label: "Cabinet & MPs", href: "/", desc: "UK Cabinet Tube Map, 650 MPs & Vote Compare" },
    { key: "pulse", label: "Civic Pulse", href: "/pulse/", desc: "Live Commons & Lords votes, Bills & petitions" },
    { key: "spend", label: "Council Spend", href: "/spend/", desc: "£3.79bn audited 2026/27 council £500+ receipts" },
    { key: "uk-bill", label: "UK Bill", href: "/uk-bill/", desc: "Blair to Starmer cash vs. multi-year pledges" },
    { key: "grid-curtailment", label: "Grid Costs", href: "/tools/grid-curtailment/", desc: "Why UK bills pay wind farms to switch off (£1.46bn+)" },
    { key: "tracker", label: "Tracker", href: "/tracker/", desc: "Manifesto pledges verified against official UK outturns" },
    { key: "action", label: "Action", href: "/action/", desc: "Open UK consultations & how to respond" },
    { key: "embed", label: "Embed", href: "/embed/", desc: "Free attribution-linked civic widgets for any site" },
    { key: "videos", label: "Videos", href: "/#videos", desc: "Latest Worth Hearing YouTube clips & explainers" },
  ];

  function getSavedTheme(fallback) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch {}
    return fallback || "dark";
  }

  function applyTheme(theme) {
    const normalized = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = normalized;
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {}
    document.querySelectorAll("[data-wh-set-theme]").forEach((btn) => {
      const active = btn.getAttribute("data-wh-set-theme") === normalized;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    window.dispatchEvent(new CustomEvent("wh:themechange", { detail: { theme: normalized } }));
  }

  function renderHeader(mount) {
    const activeKey = mount.getAttribute("data-active") || "cabinet";
    const subtitle = mount.getAttribute("data-subtitle") || "NON-PARTISAN UK PARLIAMENT DATA";
    const defaultTheme = mount.getAttribute("data-default-theme") || "dark";
    const currentTheme = getSavedTheme(defaultTheme);

    const desktopLinks = NAV_ITEMS.map((item) => {
      const isActive = item.key === activeKey;
      return `<a class="wh-nav-link${isActive ? " active" : ""}" href="${item.href}"${isActive ? ' aria-current="page"' : ""}>${item.label}</a>`;
    }).join("");

    const drawerLinks = NAV_ITEMS.map((item) => {
      const isActive = item.key === activeKey;
      return `<a class="wh-drawer-link${isActive ? " active" : ""}" href="${item.href}"${isActive ? ' aria-current="page"' : ""}>
        <strong>${item.label}</strong>
        <span>${item.desc}</span>
      </a>`;
    }).join("");

    mount.innerHTML = `
      <div class="wh-stripe" aria-hidden="true"></div>
      <header class="wh-header">
        <div class="wh-header-inner">
          <a class="wh-brand" href="/">
            <svg viewBox="0 0 40 40" width="36" height="36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <rect x="1" y="1" width="38" height="38" rx="7" fill="#171A22" stroke="#4EA8A2" stroke-width="1.6"/>
              <path d="M8 12L13.5 28L20 15.5L26.5 28L32 12" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="20" cy="11" r="2.2" fill="#4EA8A2"/>
            </svg>
            <span class="wh-brand-text">
              <span class="wh-brand-name">WORTH HEARING</span>
              <span class="wh-brand-sub">${subtitle}</span>
            </span>
          </a>

          <nav class="wh-nav-desktop" aria-label="Primary navigation">
            ${desktopLinks}
          </nav>

          <div class="wh-header-right">
            <div class="wh-theme-toggle" role="group" aria-label="Appearance">
              <button class="wh-theme-btn${currentTheme === "dark" ? " active" : ""}" type="button" data-wh-set-theme="dark" aria-pressed="${currentTheme === "dark"}">Dark</button>
              <button class="wh-theme-btn${currentTheme === "light" ? " active" : ""}" type="button" data-wh-set-theme="light" aria-pressed="${currentTheme === "light"}">Light</button>
            </div>
            <button class="wh-menu-btn" id="whMenuOpen" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="whMobileDrawer">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              </svg>
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>

      <div class="wh-drawer-backdrop" id="whDrawerBackdrop"></div>
      <aside class="wh-drawer" id="whMobileDrawer" aria-label="Mobile navigation" aria-hidden="true">
        <div class="wh-drawer-head">
          <span class="wh-drawer-title">WORTH HEARING · PAGES</span>
          <button class="wh-drawer-close" id="whMenuClose" type="button" aria-label="Close menu">✕</button>
        </div>
        <nav class="wh-drawer-links">
          ${drawerLinks}
        </nav>
        <div class="wh-drawer-foot">
          <a class="wh-drawer-live" href="https://www.youtube.com/watch?v=Yw3fS8j08SE" target="_blank" rel="noopener">
            ● Worth Hearing Live 24/7 ↗
          </a>
        </div>
      </aside>
    `;

    applyTheme(currentTheme);

    mount.querySelectorAll("[data-wh-set-theme]").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.getAttribute("data-wh-set-theme")));
    });

    const openBtn = document.getElementById("whMenuOpen");
    const closeBtn = document.getElementById("whMenuClose");
    const drawer = document.getElementById("whMobileDrawer");
    const backdrop = document.getElementById("whDrawerBackdrop");

    function setDrawer(open) {
      drawer.classList.toggle("open", open);
      backdrop.classList.toggle("open", open);
      drawer.setAttribute("aria-hidden", String(!open));
      openBtn.setAttribute("aria-expanded", String(open));
      document.body.style.overflow = open ? "hidden" : "";
    }

    openBtn.addEventListener("click", () => setDrawer(true));
    closeBtn.addEventListener("click", () => setDrawer(false));
    backdrop.addEventListener("click", () => setDrawer(false));
    drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setDrawer(false)));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("open")) setDrawer(false);
    });
  }

  function renderFooter(mount) {
    const extraSource = mount.getAttribute("data-sources") || "UK Parliament APIs (members-api · commonsvotes-api · lordsvotes-api · bills-api · interests-api)";
    mount.innerHTML = `
      <footer class="wh-footer">
        <div class="wh-footer-inner">
          <div>
            <nav class="wh-footer-pages" aria-label="Footer navigation">
              <a href="/">Cabinet &amp; MPs</a>
              <a href="/mp/">650 MPs</a>
              <a href="/pulse/">Civic Pulse</a>
              <a href="/spend/">Council Spend</a>
              <a href="/uk-bill/">UK Bill</a>
              <a href="/tools/grid-curtailment/">Grid Costs</a>
              <a href="/tracker/">Tracker</a>
              <a href="/action/">Action</a>
              <a href="/embed/">Embed</a>
              <a href="/links/">Quick Links</a>
              <a href="/#videos">YouTube Videos</a>
            </nav>
            <p class="wh-footer-meta">
              <strong>Worth Hearing</strong> · Independent, non-partisan UK Parliament &amp; public spending tracker.
              Contains Parliamentary information licensed under the
              <a href="https://www.parliament.uk/site-information/copyright-parliament/open-parliament-licence/" target="_blank" rel="noopener">Open Parliament Licence v3.0</a>
              and public sector information licensed under the
              <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noopener">Open Government Licence v3.0</a>.
              Worth Hearing dataset compilations are licensed under
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.<br/>
              Sources: ${extraSource}
            </p>
          </div>
          <nav class="wh-footer-socials" aria-label="Follow Worth Hearing">
            <a href="https://www.youtube.com/@worthhearing_official" target="_blank" rel="noopener">YouTube ↗</a>
            <a href="https://www.tiktok.com/@worthhearingofficial" target="_blank" rel="noopener">TikTok</a>
            <a href="https://www.instagram.com/worthhearingofficial/" target="_blank" rel="noopener">Instagram</a>
            <a href="https://www.facebook.com/people/Worth-Hearing/61597196006540/" target="_blank" rel="noopener">Facebook</a>
            <a href="mailto:worthhearingofficial@gmail.com">Email</a>
          </nav>
        </div>
      </footer>
    `;
  }

  function boot() {
    const headerMount = document.getElementById("wh-site-header") || document.getElementById("wh-nav-mount");
    if (headerMount) renderHeader(headerMount);
    const footerMount = document.getElementById("wh-site-footer");
    if (footerMount) renderFooter(footerMount);
  }

  window.WHNav = { applyTheme, getSavedTheme };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
