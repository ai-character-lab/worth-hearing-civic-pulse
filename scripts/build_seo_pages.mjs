#!/usr/bin/env node
/**
 * Deterministic SEO & Discovery Page Generator for worthhearing.co.uk
 *
 * Reads local primary JSON snapshots and emits crawlable, zero-dependency static HTML:
 *   - public/action/index.html          (Open consultations hub)
 *   - public/links/index.html           (Mobile-first bio/quick-links hub)
 *   - public/mp/index.html              (All 650 sitting MPs directory)
 *   - public/mp/slugs.json              ({ "<memberId>": "<slug>" } for cabinet.js)
 *   - public/mp/<slug>/index.html       (650 MP pages: pre-rendered IPSA + live /api/mp/:id hydration)
 *   - public/spend/<slug>/index.html    (10 audited council spending pages)
 *   - public/sitemap.xml                (Complete sitemap, ~672 URLs)
 *
 * Usage: node scripts/build_seo_pages.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const DOMAIN = "https://worthhearing.co.uk";
const CF_TOKEN = "efda712258ca4f14a9114090798bd68e";
const TODAY = "2026-12-29";

const CF_BEACON = `  <!-- Cloudflare Web Analytics --><script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${CF_TOKEN}"}'></script><!-- End Cloudflare Web Analytics -->`;

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtGbp(n, decimals = 0) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "£0";
  return (
    "£" +
    num.toLocaleString("en-GB", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  );
}

function fmtShortGbp(n) {
  const num = Number(n) || 0;
  if (num >= 1e9) return `£${(num / 1e9).toFixed(2)}bn`;
  if (num >= 1e6) return `£${(num / 1e6).toFixed(1)}m`;
  if (num >= 1e3) return `£${Math.round(num / 1e3).toLocaleString("en-GB")}k`;
  return fmtGbp(num);
}

function slugifyMpName(rawName) {
  let s = String(rawName || "").trim();
  s = s.replace(
    /^(?:the\s+)?(?:rt\s+hon\.?\s+)?(?:sir|dame|lord|lady|baroness|dr|mr|mrs|ms|miss|prof|rev\.?|col\.?|maj\.?|capt\.?)\s+/i,
    ""
  );
  // Handle double honorifics like "The Rt Hon Sir ..."
  s = s.replace(/^(?:sir|dame|lord|lady|baroness|dr|mr|mrs|ms|miss)\s+/i, "");
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeFile(relPath, content) {
  const full = path.join(PUBLIC_DIR, relPath);
  ensureDir(path.dirname(full));
  fs.writeFileSync(full, content, "utf8");
}

function baseHead({ title, description, canonical, ogImage = `${DOMAIN}/og-pulse.png`, jsonLd = null, extraHead = "" }) {
  const ldTag = jsonLd
    ? `\n  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
    : "";
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(canonical)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta name="theme-color" content="#111318" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Worth Hearing" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:image" content="${esc(ogImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@worthhearinguk" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${esc(ogImage)}" />${ldTag}
  <script>(function(){try{var t=localStorage.getItem("wh-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}})();</script>
  <link rel="stylesheet" href="/styles.css" />
  <link rel="stylesheet" href="/site-nav.css" />${extraHead}
</head>`;
}

function signalScript(eventType, targetKey) {
  return `  <script>
    (function () {
      function resolveSrc(fb) {
        try {
          var p = new URLSearchParams(window.location.search).get('src');
          if (p && /^[a-z0-9_-]{1,40}$/i.test(p)) {
            var c = p.toLowerCase();
            sessionStorage.setItem('wh_src', c);
            return c;
          }
          var s = sessionStorage.getItem('wh_src');
          if (s && /^[a-z0-9_-]{1,40}$/i.test(s)) return s;
        } catch (e) {}
        return fb;
      }
      try {
        fetch('/api/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event_type: ${JSON.stringify(eventType)}, target_key: ${JSON.stringify(targetKey)}, source: resolveSrc('web') }),
          keepalive: true
        }).catch(function () {});
      } catch (e) {}
    })();
  </script>`;
}

const mps = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "cabinet/mps-index.json"), "utf8"));
const ipsaDoc = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "cabinet/ipsa-costs.json"), "utf8"));
const spendDoc = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "spend/data.json"), "utf8"));

const ipsaYear = ipsaDoc.financial_year || "2025-26";
const basicSalary = Number(ipsaDoc.basic_mp_salary) || 93904;
const ipsaById = new Map((ipsaDoc.mps || []).map((r) => [String(r.id), r]));

// Assign unique slugs for all 650 MPs
const usedSlugs = new Set();
const mpSlugs = {};
const mpsWithSlugs = mps
  .slice()
  .sort((a, b) => String(a.name).localeCompare(String(b.name)))
  .map((mp) => {
    let base = slugifyMpName(mp.name) || `mp-${mp.id}`;
    let slug = base;
    if (usedSlugs.has(slug)) slug = `${base}-${mp.id}`;
    usedSlugs.add(slug);
    mpSlugs[String(mp.id)] = slug;
    return { ...mp, slug };
  });

writeFile("mp/slugs.json", JSON.stringify(mpSlugs));

// --- 1. /action/index.html ---
const actionHubHtml = `${baseHead({
  title: "Open UK Consultations & Action Guides | Worth Hearing",
  description:
    "Plain-English, non-partisan guides to active UK public consultations with direct GOV.UK response links, balanced arguments, and closing dates.",
  canonical: `${DOMAIN}/action/`,
  jsonLd: {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Open UK Consultations & Action Guides | Worth Hearing",
    url: `${DOMAIN}/action/`,
    publisher: { "@type": "Organization", name: "Worth Hearing", url: `${DOMAIN}/` },
  },
  extraHead: `
  <style>
    .hub-wrap { max-width: 960px; margin: 0 auto; padding: 28px 16px 56px; }
    .hub-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 16px; margin-top: 20px; }
    .act-card { background: var(--surface, #171A22); border: 1px solid var(--border, #262B36); border-radius: 10px; padding: 20px; display: flex; flex-direction: column; gap: 10px; text-decoration: none; color: inherit; transition: border-color .15s ease; }
    .act-card:hover { border-color: #4EA8A2; }
    .act-pill { align-self: flex-start; font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: 4px 9px; border-radius: 999px; background: rgba(224,109,83,0.16); color: #E06D53; }
    .act-card h2 { margin: 0; font-size: 1.2rem; line-height: 1.25; }
    .act-card p { margin: 0; font-size: .94rem; color: var(--muted, #9AA5B8); line-height: 1.5; }
    .act-cta { margin-top: auto; font-size: .88rem; font-weight: 700; color: #4EA8A2; }
    html[data-theme="light"] .act-pill { color: #B63F26; background: rgba(192,74,50,0.12); }
    html[data-theme="light"] .act-cta { color: #0F6E6A; }
  </style>`,
})}
<body>
  <div id="wh-site-header" data-active="action" data-subtitle="OPEN UK CONSULTATIONS &amp; ACTION"></div>
  <main class="hub-wrap">
    <div class="eyebrow">OPEN STATUTORY CONSULTATIONS · NEUTRAL EVIDENCE</div>
    <h1 style="margin:6px 0 8px;font-size:clamp(1.7rem,3.5vw,2.3rem);">Active UK Consultations &amp; How to Respond</h1>
    <p style="margin:0;color:var(--muted,#9AA5B8);max-width:68ch;font-size:1.02rem;">
      Short, balanced guides to open UK government consultations. Each page links straight to the official response form, summarises both sides, and tracks the outcome.
    </p>

    <div class="hub-grid">
      <a class="act-card" href="/action/nhs-pension-2027/">
        <span class="act-pill">Closes 14 Jan 2027</span>
        <h2>NHS Pension Scheme: Proposed Changes for April 2027</h2>
        <p>Four technical DHSC amendments across the 1995, 2008, and 2015 NHS Pension regulations. Member benefits stay unchanged; includes survivor and opt-out rules.</p>
        <span class="act-cta">Read guide &amp; respond (worthhearing.co.uk/nhs) →</span>
      </a>

      <a class="act-card" href="/action/crown-hosting/">
        <span class="act-pill">FOI Due 26 Jan 2027</span>
        <h2>Crown Hosting £178m Deal &amp; Cabinet Office Exit</h2>
        <p>Ark Data Centres acquired the Cabinet Office's 25.1% stake 22 days after a £178m Home Office contract. Read the Companies House trail, draft an MP question, and get the FOI reply.</p>
        <span class="act-cta">Read brief &amp; FOI alert (worthhearing.co.uk/crown) →</span>
      </a>

      <a class="act-card" href="/action/council-transparency/">
        <span class="act-pill">Closes 8 Feb 2027</span>
        <h2>Defend Council Spend Transparency</h2>
        <p>MHCLG proposals on local authority spending disclosure. Paired with our audited £3.79bn 10-council £500+ transparency database.</p>
        <span class="act-cta">Read guide &amp; respond (worthhearing.co.uk/council) →</span>
      </a>
    </div>

    <div class="hub-grid" style="margin-top:24px;">
      <a class="act-card" href="/tracker/">
        <span class="act-pill" style="background:rgba(78,168,162,0.16);color:#4EA8A2;">Tracker</span>
        <h2>UK Promise &amp; Delivery Tracker</h2>
        <p>Manifesto pledges and major announcements checked against official ONS, OBR, and departmental outturns.</p>
        <span class="act-cta">Open tracker →</span>
      </a>
      <a class="act-card" href="/mp/">
        <span class="act-pill" style="background:rgba(78,168,162,0.16);color:#4EA8A2;">650 MPs</span>
        <h2>Look Up Any UK MP</h2>
        <p>Check your MP's IPSA business costs, recent Commons voting record, and declared financial interests.</p>
        <span class="act-cta">Browse all 650 MPs →</span>
      </a>
    </div>
  </main>
  <div id="wh-site-footer" data-sources="GOV.UK Consultations · UK Parliament Open Data (OPL v3.0)"></div>
  <script src="/site-nav.js"></script>
${signalScript("action_view", "action-hub")}
${CF_BEACON}
</body>
</html>
`;
writeFile("action/index.html", actionHubHtml);

// --- 2. /links/index.html ---
const linksHtml = `${baseHead({
  title: "Quick Links & Interactive Tools | Worth Hearing",
  description:
    "All Worth Hearing UK Parliament tools, open consultations, council spending audits, live streams, and free embeds in one fast mobile-friendly hub.",
  canonical: `${DOMAIN}/links/`,
  jsonLd: {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Quick Links & Interactive Tools | Worth Hearing",
    url: `${DOMAIN}/links/`,
    publisher: { "@type": "Organization", name: "Worth Hearing", url: `${DOMAIN}/` },
  },
  extraHead: `
  <style>
    .links-wrap { max-width: 560px; margin: 0 auto; padding: 26px 16px 56px; }
    .links-head { text-align: center; margin-bottom: 22px; }
    .links-head h1 { margin: 8px 0 6px; font-size: 1.55rem; letter-spacing: .01em; }
    .links-head p { margin: 0; font-size: .94rem; color: var(--muted, #9AA5B8); }
    .links-group { margin-top: 20px; }
    .links-label { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--teal, #4EA8A2); margin: 0 0 8px 4px; }
    .links-list { display: grid; gap: 10px; }
    .l-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border-radius: 10px; background: var(--surface, #171A22); border: 1px solid var(--border, #262B36); text-decoration: none; color: inherit; transition: border-color .15s ease, transform .12s ease; }
    .l-card:hover { border-color: #4EA8A2; transform: translateY(-1px); }
    .l-card.hot { border-color: rgba(224,109,83,0.65); }
    .l-card strong { display: block; font-size: .98rem; line-height: 1.25; }
    .l-card span { display: block; font-size: .82rem; color: var(--muted, #9AA5B8); margin-top: 2px; }
    .l-arrow { font-size: 1.1rem; color: #4EA8A2; flex-shrink: 0; font-weight: 700; }
    .l-card.hot .l-arrow { color: #E06D53; }
    html[data-theme="light"] .links-label, html[data-theme="light"] .l-arrow { color: #0F6E6A; }
    html[data-theme="light"] .l-card.hot .l-arrow { color: #C04A32; }
  </style>`,
})}
<body>
  <div id="wh-site-header" data-active="cabinet" data-subtitle="QUICK LINKS &amp; TOOLS"></div>
  <main class="links-wrap">
    <div class="links-head">
      <div class="eyebrow">INDEPENDENT · CROSS-PARTY · PRIMARY SOURCES</div>
      <h1>Worth Hearing — Quick Links</h1>
      <p>Every interactive tool, open consultation, and live Parliament tracker mentioned in our videos.</p>
    </div>

    <section class="links-group" aria-label="Live stream">
      <div class="links-label">Live Now · 24/7</div>
      <div class="links-list">
        <a class="l-card hot" data-lkey="live-stream" href="https://www.youtube.com/watch?v=Yw3fS8j08SE" target="_blank" rel="noopener">
          <div>
            <strong>🔴 Worth Hearing Live (24/7 Interactive Stream)</strong>
            <span>Type any UK postcode, MP or MSP in chat · Commons, Lords, Holyrood &amp; petitions</span>
          </div>
          <span class="l-arrow">↗</span>
        </a>
      </div>
    </section>

    <section class="links-group" aria-label="Open consultations">
      <div class="links-label">Open Consultations</div>
      <div class="links-list">
        <a class="l-card hot" data-lkey="nhs-pension-2027" href="/action/nhs-pension-2027/">
          <div>
            <strong>NHS Pension Scheme (April 2027 Changes)</strong>
            <span>Closes 14 Jan 2027 · Plain-English guide &amp; DHSC link</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
        <a class="l-card hot" data-lkey="crown-hosting" href="/action/crown-hosting/">
          <div>
            <strong>Crown Hosting £178m Deal &amp; FOI Brief</strong>
            <span>FOI reply due 26 Jan 2027 · Companies House trail &amp; alert</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
        <a class="l-card hot" data-lkey="council-transparency" href="/action/council-transparency/">
          <div>
            <strong>Defend Council Spend Transparency</strong>
            <span>Closes 8 Feb 2027 · MHCLG consultation &amp; receipts</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
      </div>
    </section>

    <section class="links-group" aria-label="Interactive tools">
      <div class="links-label">Interactive Tools &amp; Receipts</div>
      <div class="links-list">
        <a class="l-card" data-lkey="mp-directory" href="/mp/">
          <div>
            <strong>Look Up Any of 650 UK MPs</strong>
            <span>IPSA costs, live Commons votes &amp; declared interests</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
        <a class="l-card" data-lkey="grid-curtailment" href="/tools/grid-curtailment/">
          <div>
            <strong>Grid Costs: Why Bills Pay Wind Farms to Switch Off</strong>
            <span>Live UK grid data &amp; £1.46bn+ curtailment breakdown</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
        <a class="l-card" data-lkey="council-spend" href="/spend/">
          <div>
            <strong>Council Spend Spotlight (£3.79bn Audit)</strong>
            <span>428,512 £500+ payments across 10 English councils</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
        <a class="l-card" data-lkey="tracker" href="/tracker/">
          <div>
            <strong>UK Promise &amp; Delivery Tracker</strong>
            <span>Manifesto pledges checked against official data</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
        <a class="l-card" data-lkey="pulse" href="/pulse/">
          <div>
            <strong>Live Civic Pulse (Bills, Votes &amp; Petitions)</strong>
            <span>Real-time Commons &amp; Lords divisions feed</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
        <a class="l-card" data-lkey="uk-bill" href="/uk-bill/">
          <div>
            <strong>The UK Bill (1997–2026)</strong>
            <span>Cash outturns vs. multi-year overseas &amp; asylum pledges</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
      </div>
    </section>

    <section class="links-group" aria-label="Free embeds">
      <div class="links-label">Free Embeds</div>
      <div class="links-list">
        <a class="l-card" data-lkey="embed" href="/embed/">
          <div>
            <strong>Embed Free Civic Widgets on Your Site</strong>
            <span>Live UK grid widget for journalists, blogs &amp; researchers</span>
          </div>
          <span class="l-arrow">→</span>
        </a>
      </div>
    </section>
  </main>
  <div id="wh-site-footer" data-sources="UK Parliament APIs (OPL v3.0) · GOV.UK · IPSA · ONS · NESO"></div>
  <script src="/site-nav.js"></script>
  <script>
    (function () {
      function resolveSrc(fb) {
        try {
          var p = new URLSearchParams(window.location.search).get('src');
          if (p && /^[a-z0-9_-]{1,40}$/i.test(p)) {
            var c = p.toLowerCase();
            sessionStorage.setItem('wh_src', c);
            return c;
          }
          var s = sessionStorage.getItem('wh_src');
          if (s && /^[a-z0-9_-]{1,40}$/i.test(s)) return s;
        } catch (e) {}
        return fb;
      }
      var activeSrc = resolveSrc('links');
      document.querySelectorAll('[data-lkey]').forEach(function (el) {
        el.addEventListener('click', function () {
          try {
            fetch('/api/signal', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ event_type: 'links_click', target_key: el.getAttribute('data-lkey'), source: activeSrc }),
              keepalive: true
            }).catch(function () {});
          } catch (e) {}
        });
      });
    })();
  </script>
${CF_BEACON}
</body>
</html>
`;
writeFile("links/index.html", linksHtml);

// --- 3. /mp/index.html (650 MPs Directory) ---
const mpCardsHtml = mpsWithSlugs
  .map((mp) => {
    const ipsa = ipsaById.get(String(mp.id));
    const costLabel = ipsa ? `${fmtShortGbp(ipsa.total)} IPSA` : "Live record";
    return `<a class="mp-dir-card" href="/mp/${esc(mp.slug)}/" data-q="${esc(`${mp.name} ${mp.seat} ${mp.partyName || mp.party}`.toLowerCase())}">
      <img class="mp-dir-img" src="${esc(mp.thumb)}" alt="" loading="lazy" width="44" height="44" />
      <div class="mp-dir-meta">
        <div class="mp-dir-name">${esc(mp.name)}</div>
        <div class="mp-dir-sub">${esc(mp.seat)}</div>
        <div class="mp-dir-tags">
          <span class="mp-party-dot" style="background:${esc(mp.partyColor || "#64748B")};"></span>
          <span>${esc(mp.partyName || mp.party)}</span>
          <span class="mp-cost-tag">${esc(costLabel)}</span>
        </div>
      </div>
    </a>`;
  })
  .join("\n");

const mpIndexHtml = `${baseHead({
  title: "All 650 UK MPs Directory — Voting Records, Interests & IPSA Costs | Worth Hearing",
  description: `Browse all ${mpsWithSlugs.length} sitting UK Members of Parliament by name, constituency, or party. Inspect ${ipsaYear} IPSA business costs, live Commons voting records, and declared financial interests.`,
  canonical: `${DOMAIN}/mp/`,
  jsonLd: {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "All 650 UK MPs Directory | Worth Hearing",
    url: `${DOMAIN}/mp/`,
    numberOfItems: mpsWithSlugs.length,
    publisher: { "@type": "Organization", name: "Worth Hearing", url: `${DOMAIN}/` },
  },
  extraHead: `
  <style>
    .mp-dir-wrap { max-width: 1200px; margin: 0 auto; padding: 26px 16px 56px; }
    .mp-filter-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 18px 0; }
    .mp-filter-input { flex: 1; min-width: 240px; padding: 11px 14px; border-radius: 8px; border: 1px solid var(--border, #262B36); background: var(--surface, #171A22); color: inherit; font-size: .96rem; }
    .mp-filter-count { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: .8rem; color: var(--muted, #9AA5B8); }
    .mp-dir-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 10px; }
    .mp-dir-card { display: flex; align-items: center; gap: 12px; padding: 11px 13px; border-radius: 9px; background: var(--surface, #171A22); border: 1px solid var(--border, #262B36); text-decoration: none; color: inherit; transition: border-color .14s ease; }
    .mp-dir-card:hover { border-color: #4EA8A2; }
    .mp-dir-card.hidden { display: none; }
    .mp-dir-img { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex-shrink: 0; background: #262B36; }
    .mp-dir-meta { min-width: 0; flex: 1; }
    .mp-dir-name { font-weight: 700; font-size: .94rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mp-dir-sub { font-size: .8rem; color: var(--muted, #9AA5B8); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mp-dir-tags { display: flex; align-items: center; gap: 6px; margin-top: 3px; font-size: .74rem; color: var(--muted, #9AA5B8); }
    .mp-party-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
    .mp-cost-tag { margin-left: auto; font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: .72rem; color: #4EA8A2; }
    html[data-theme="light"] .mp-cost-tag { color: #0F6E6A; }
  </style>`,
})}
<body>
  <div id="wh-site-header" data-active="cabinet" data-subtitle="ALL 650 UK MPs DIRECTORY"></div>
  <main class="mp-dir-wrap">
    <div class="eyebrow">OPEN PARLIAMENT LICENCE v3.0 · ${esc(ipsaYear)} IPSA SNAPSHOT</div>
    <h1 style="margin:6px 0 8px;font-size:clamp(1.7rem,3.4vw,2.25rem);">All ${mpsWithSlugs.length} UK Members of Parliament</h1>
    <p style="margin:0;color:var(--muted,#9AA5B8);max-width:68ch;">
      Every sitting MP has a permanent page with pre-rendered ${esc(ipsaYear)} IPSA business costs, live Commons divisions, 2024 election results, and declared financial interests.
    </p>

    <div class="mp-filter-bar">
      <input id="mpDirFilter" class="mp-filter-input" type="search" placeholder="Filter by MP name, constituency, or party (e.g. Aberdeen, Conservative, Reform)…" autocomplete="off" />
      <span id="mpDirCount" class="mp-filter-count">${mpsWithSlugs.length} MPs shown</span>
    </div>

    <div class="mp-dir-grid" id="mpDirGrid">
${mpCardsHtml}
    </div>
  </main>
  <div id="wh-site-footer" data-sources="members-api · commonsvotes-api · interests-api · IPSA ${esc(ipsaYear)}"></div>
  <script src="/site-nav.js"></script>
  <script>
    (function () {
      var input = document.getElementById('mpDirFilter');
      var countEl = document.getElementById('mpDirCount');
      var cards = Array.prototype.slice.call(document.querySelectorAll('.mp-dir-card'));
      if (input) {
        input.addEventListener('input', function () {
          var q = input.value.trim().toLowerCase();
          var shown = 0;
          cards.forEach(function (c) {
            var hit = !q || c.getAttribute('data-q').indexOf(q) !== -1;
            c.classList.toggle('hidden', !hit);
            if (hit) shown++;
          });
          countEl.textContent = shown + ' MP' + (shown === 1 ? '' : 's') + ' shown';
        });
      }
    })();
  </script>
${CF_BEACON}
</body>
</html>
`;
writeFile("mp/index.html", mpIndexHtml);

// --- 4. /mp/<slug>/index.html (650 Individual MP Pages) ---
for (const mp of mpsWithSlugs) {
  const ipsa = ipsaById.get(String(mp.id)) || null;
  const displayName = mp.name;
  const partyName = mp.partyName || mp.party || "Independent";
  const partyColor = mp.partyColor || "#64748B";
  const canonical = `${DOMAIN}/mp/${mp.slug}/`;
  const title = `${displayName} MP (${mp.seat}) — Voting Record, Interests & IPSA Costs | Worth Hearing`;
  const description = ipsa
    ? `${displayName} (${partyName}, ${mp.seat}). ${ipsaYear} IPSA business costs: ${fmtGbp(ipsa.total)} (staffing, office, accommodation & travel). Inspect live Commons votes and declared financial interests.`
    : `${displayName} (${partyName}, ${mp.seat}). Inspect live UK Parliament Commons voting records, 2024 election results, and declared financial interests.`;

  let ipsaSectionHtml = `<p style="color:var(--muted,#9AA5B8);font-size:.94rem;margin:0;">No ${esc(ipsaYear)} IPSA business-cost summary is matched to this Member yet (for example, a recent by-election MP). Basic annual MP salary is ${fmtGbp(basicSalary)}.</p>`;
  if (ipsa) {
    const cats = [
      { label: "Staffing", val: Number(ipsa.staff) || 0, cap: Number(ipsa.staff_cap) || 0, color: "#38BDF8" },
      { label: "Office", val: Number(ipsa.office) || 0, cap: Number(ipsa.office_cap) || 0, color: "#A78BFA" },
      { label: "Accommodation", val: Number(ipsa.accom) || 0, cap: Number(ipsa.accom_cap) || 0, color: "#F59E0B" },
      { label: "Travel", val: Number(ipsa.travel) || 0, cap: Math.max(Number(ipsa.travel) || 0, 20000), color: "#34D399" },
      { label: "Other", val: Number(ipsa.other) || 0, cap: Math.max(Number(ipsa.other) || 0, 5000), color: "#94A3B8" },
    ];
    const rowsHtml = cats
      .filter((c) => c.label !== "Other" || c.val > 0)
      .map((c) => {
        const pct = c.cap > 0 ? Math.min(100, (c.val / c.cap) * 100) : 0;
        const capText = c.label === "Travel" || c.label === "Other" ? "No fixed cap" : `Cap ${fmtGbp(c.cap)}`;
        return `<div class="mp-bar-row">
          <div class="mp-bar-lbl"><strong>${esc(c.label)}</strong><span>${esc(capText)}</span></div>
          <div class="mp-bar-track"><div class="mp-bar-fill" style="width:${pct.toFixed(1)}%;background:${c.color};"></div></div>
          <div class="mp-bar-val">${esc(fmtGbp(c.val))}</div>
        </div>`;
      })
      .join("\n");
    const topItems = Array.isArray(ipsa.top) && ipsa.top.length
      ? `<div class="mp-top-claims"><strong>Top claim categories:</strong> ${ipsa.top.slice(0, 5).map(([k, v]) => `${esc(k)} (${esc(fmtGbp(v))})`).join(" · ")}</div>`
      : "";
    ipsaSectionHtml = `
      <div class="mp-kpi-strip">
        <div class="mp-kpi"><span>Total Business Costs (${esc(ipsaYear)})</span><strong>${esc(fmtGbp(ipsa.total))}</strong></div>
        <div class="mp-kpi"><span>Status</span><strong>${ipsa.london ? "London Area MP" : "Non-London MP"}</strong></div>
        <div class="mp-kpi"><span>Basic MP Salary (${esc(ipsaYear)})</span><strong>${esc(fmtGbp(basicSalary))}</strong></div>
      </div>
      <div class="mp-bars">${rowsHtml}</div>
      ${topItems}`;
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        name: displayName,
        jobTitle: `Member of Parliament for ${mp.seat}`,
        url: canonical,
        image: mp.thumb,
        affiliation: { "@type": "Organization", name: partyName },
        sameAs: [`https://members.parliament.uk/member/${mp.id}/contact`],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Worth Hearing", item: `${DOMAIN}/` },
          { "@type": "ListItem", position: 2, name: "All 650 MPs", item: `${DOMAIN}/mp/` },
          { "@type": "ListItem", position: 3, name: displayName, item: canonical },
        ],
      },
    ],
  };

  const mpHtml = `${baseHead({
    title,
    description,
    canonical,
    jsonLd,
    extraHead: `
  <style>
    .mp-page { max-width: 960px; margin: 0 auto; padding: 24px 16px 56px; }
    .mp-crumb { font-size: .82rem; color: var(--muted, #9AA5B8); margin-bottom: 14px; }
    .mp-crumb a { color: #4EA8A2; text-decoration: none; }
    .mp-hero { display: flex; flex-wrap: wrap; gap: 18px; align-items: center; background: var(--surface, #171A22); border: 1px solid var(--border, #262B36); border-left: 5px solid ${esc(partyColor)}; border-radius: 10px; padding: 20px; }
    .mp-portrait { width: 88px; height: 88px; border-radius: 50%; object-fit: cover; border: 2px solid ${esc(partyColor)}; background: #262B36; }
    .mp-hero-main { flex: 1; min-width: 220px; }
    .mp-hero h1 { margin: 4px 0 6px; font-size: clamp(1.45rem, 3vw, 2rem); line-height: 1.15; }
    .mp-badge { display: inline-flex; align-items: center; gap: 6px; font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; background: rgba(255,255,255,0.08); }
    .mp-badge-dot { width: 8px; height: 8px; border-radius: 50%; background: ${esc(partyColor)}; }
    .mp-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .mp-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 13px; border-radius: 7px; font-size: .85rem; font-weight: 700; text-decoration: none; border: 1px solid var(--border, #262B36); color: inherit; background: transparent; }
    .mp-btn.primary { background: #4EA8A2; border-color: #4EA8A2; color: #0B1112; }
    .mp-sec { margin-top: 18px; background: var(--surface, #171A22); border: 1px solid var(--border, #262B36); border-radius: 10px; padding: 18px 20px; }
    .mp-sec h2 { margin: 0 0 12px; font-size: 1.08rem; }
    .mp-kpi-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px; margin-bottom: 14px; }
    .mp-kpi { border: 1px solid var(--border, #262B36); border-radius: 8px; padding: 11px 13px; }
    .mp-kpi span { display: block; font-size: .75rem; color: var(--muted, #9AA5B8); }
    .mp-kpi strong { display: block; font-size: 1.15rem; margin-top: 3px; font-family: "IBM Plex Mono", ui-monospace, monospace; }
    .mp-bars { display: grid; gap: 10px; }
    .mp-bar-row { display: grid; grid-template-columns: 140px 1fr 90px; gap: 10px; align-items: center; }
    .mp-bar-lbl { font-size: .84rem; line-height: 1.2; }
    .mp-bar-lbl span { display: block; font-size: .72rem; color: var(--muted, #9AA5B8); }
    .mp-bar-track { height: 10px; border-radius: 999px; background: rgba(148,163,184,0.18); overflow: hidden; }
    .mp-bar-fill { height: 100%; border-radius: 999px; }
    .mp-bar-val { text-align: right; font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: .84rem; font-weight: 700; }
    .mp-top-claims { margin-top: 12px; font-size: .8rem; color: var(--muted, #9AA5B8); }
    .mp-live-row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--border, #262B36); font-size: .88rem; }
    .mp-live-row:last-child { border-bottom: 0; }
    .mp-vote-pill { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: .74rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; flex-shrink: 0; }
    .mp-vote-aye { background: rgba(16,185,129,0.18); color: #34D399; }
    .mp-vote-no { background: rgba(224,109,83,0.18); color: #E06D53; }
    .mp-live-banner { display: none; align-items: center; justify-content: space-between; gap: 10px; margin-top: 14px; padding: 11px 15px; border-radius: 9px; border: 1px solid rgba(224,109,83,0.65); background: rgba(224,109,83,0.11); color: inherit; text-decoration: none; font-size: .89rem; font-weight: 600; }
    .mp-live-banner.visible { display: flex; }
    .mp-live-banner:hover { border-color: #E06D53; }
    .mp-live-arrow { color: #E06D53; font-weight: 700; flex-shrink: 0; }
    html[data-theme="light"] .mp-crumb a { color: #0F6E6A; }
    html[data-theme="light"] .mp-btn.primary { background: #0F6E6A; border-color: #0F6E6A; color: #FFFFFF; }
    html[data-theme="light"] .mp-vote-aye { color: #047857; }
    html[data-theme="light"] .mp-vote-no { color: #B63F26; }
    html[data-theme="light"] .mp-live-banner { background: rgba(192,74,50,0.08); border-color: rgba(192,74,50,0.5); }
    html[data-theme="light"] .mp-live-arrow { color: #B63F26; }
    @media (max-width: 560px) { .mp-bar-row { grid-template-columns: 105px 1fr 76px; gap: 7px; } }
  </style>`,
  })}
<body>
  <div id="wh-site-header" data-active="cabinet" data-subtitle="MP VOTING &amp; EXPENSES RECORD"></div>
  <main class="mp-page">
    <nav class="mp-crumb" aria-label="Breadcrumb">
      <a href="/">Worth Hearing</a> / <a href="/mp/">All 650 MPs</a> / <span>${esc(displayName)}</span>
    </nav>

    <section class="mp-hero">
      <img class="mp-portrait" src="${esc(mp.thumb)}" alt="${esc(displayName)} MP portrait" width="88" height="88" />
      <div class="mp-hero-main">
        <span class="mp-badge"><span class="mp-badge-dot"></span>${esc(partyName)}</span>
        <h1>${esc(displayName)} MP</h1>
        <div style="color:var(--muted,#9AA5B8);font-size:.96rem;">Constituency: <strong>${esc(mp.seat)}</strong> · Member ID #${mp.id}</div>
        <div class="mp-actions">
          <a class="mp-btn primary" href="/?mp=${mp.id}">Open interactive card →</a>
          <a class="mp-btn" href="https://members.parliament.uk/member/${mp.id}/contact" target="_blank" rel="noopener">Contact on Parliament.uk ↗</a>
          <a class="mp-btn" href="/action/">Open Consultations</a>
        </div>
      </div>
    </section>

    <a class="mp-live-banner" id="mpLiveBanner" data-live-bridge="${esc(mp.slug)}" href="https://www.youtube.com/watch?v=Yw3fS8j08SE" target="_blank" rel="noopener">
      <span>🔴 House of Commons Live Now — Watch &amp; type &ldquo;${esc(displayName)}&rdquo; or your postcode in chat</span>
      <span class="mp-live-arrow" aria-hidden="true">↗</span>
    </a>

    <section class="mp-sec" aria-label="IPSA business costs">
      <h2>IPSA Business Costs &amp; Expenses (${esc(ipsaYear)})</h2>
      ${ipsaSectionHtml}
      <p style="font-size:.78rem;color:var(--muted,#9AA5B8);margin:12px 0 0;">Note: IPSA business costs cover office rent, constituency staff, travel, and London/constituency accommodation to carry out parliamentary duties — they are not personal income.</p>
    </section>

    <section class="mp-sec" aria-label="2024 General Election result">
      <h2>2024 General Election Result (${esc(mp.seat)})</h2>
      <div id="mpElection" style="color:var(--muted,#9AA5B8);font-size:.9rem;">Loading official constituency result from UK Parliament API…</div>
    </section>

    <section class="mp-sec" aria-label="Recent Commons voting record">
      <h2>Recent Commons Divisions</h2>
      <div id="mpVotes" style="color:var(--muted,#9AA5B8);font-size:.9rem;">Loading latest recorded divisions from Commons Votes API…</div>
    </section>

    <section class="mp-sec" aria-label="Registered financial interests">
      <h2>Register of Financial Interests</h2>
      <div id="mpInterests" style="color:var(--muted,#9AA5B8);font-size:.9rem;">Loading declared financial interests from UK Parliament API…</div>
    </section>

    <section class="mp-sec" style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;">
      <div style="font-size:.9rem;color:var(--muted,#9AA5B8);">Check how this MP compares alongside UK pledges and public spending.</div>
      <div class="mp-actions" style="margin-top:0;">
        <a class="mp-btn" href="/tracker/">Promise Tracker</a>
        <a class="mp-btn" href="/spend/">Council Spend</a>
        <a class="mp-btn" href="/tools/grid-curtailment/">Grid Costs</a>
        <a class="mp-btn" href="/mp/">All 650 MPs</a>
        <a class="mp-btn" data-live-bridge="${esc(mp.slug)}" href="https://www.youtube.com/watch?v=Yw3fS8j08SE" target="_blank" rel="noopener">24/7 Live Tracker ↗</a>
      </div>
    </section>
  </main>
  <div id="wh-site-footer" data-sources="members-api · commonsvotes-api · interests-api · IPSA ${esc(ipsaYear)}"></div>
  <script src="/site-nav.js"></script>
  <script>
    (function () {
      function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
      fetch('/api/mp/${mp.id}')
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) {
          var elEl = document.getElementById('mpElection');
          if (d.election && Array.isArray(d.election.candidates) && d.election.candidates.length) {
            var summary = '<div style="margin-bottom:10px;font-size:.88rem;">Majority: <strong>' + (d.election.majority != null ? Number(d.election.majority).toLocaleString('en-GB') : 'N/A') + '</strong>'
              + (d.election.turnoutPct != null ? ' · Turnout: <strong>' + esc(d.election.turnoutPct) + '%</strong>' : '')
              + '</div>';
            var rows = d.election.candidates.map(function (c) {
              return '<div class="mp-live-row"><span><strong style="color:' + esc(c.color) + ';">' + esc(c.party) + '</strong> ' + esc(c.name) + '</span><span style="font-family:IBM Plex Mono,monospace;font-size:.82rem;">' + Number(c.votes).toLocaleString('en-GB') + ' (' + esc(c.pct) + '%)</span></div>';
            }).join('');
            elEl.innerHTML = summary + rows;
          } else {
            elEl.textContent = 'Constituency election breakdown unavailable for this Member.';
          }

          var vEl = document.getElementById('mpVotes');
          if (Array.isArray(d.votes) && d.votes.length) {
            vEl.innerHTML = d.votes.map(function (v) {
              return '<div class="mp-live-row"><span><strong style="color:inherit;">' + esc(v.title) + '</strong> <span style="font-size:.78rem;opacity:.7;">(' + esc(v.date) + ' · Aye ' + v.ayeCount + ' / No ' + v.noCount + ')</span></span><span class="mp-vote-pill ' + (v.aye ? 'mp-vote-aye' : 'mp-vote-no') + '">' + (v.aye ? 'AYE' : 'NO') + '</span></div>';
            }).join('');
          } else {
            vEl.textContent = 'No recent recorded Commons divisions returned.';
          }

          var iEl = document.getElementById('mpInterests');
          if (d.interests && Array.isArray(d.interests.items) && d.interests.items.length) {
            iEl.innerHTML = '<div style="margin-bottom:8px;font-size:.84rem;"><strong>' + Number(d.interests.total || d.interests.items.length) + '</strong> total registered interest(s). Showing latest ' + d.interests.items.length + ':</div>'
              + d.interests.items.map(function (it) {
                return '<div class="mp-live-row"><span><strong>' + esc(it.category) + ':</strong> ' + esc(String(it.summary || '').slice(0, 220)) + '</span></div>';
              }).join('');
          } else {
            iEl.textContent = 'No registered financial interests returned.';
          }
        })
        .catch(function () {
          document.getElementById('mpElection').textContent = 'Live election data temporarily unavailable.';
          document.getElementById('mpVotes').textContent = 'Live division feed temporarily unavailable.';
          document.getElementById('mpInterests').textContent = 'Live interests feed temporarily unavailable.';
        });
      document.querySelectorAll('[data-live-bridge]').forEach(function (el) {
        el.addEventListener('click', function () {
          try {
            fetch('/api/signal', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ event_type: 'live_bridge_click', target_key: el.getAttribute('data-live-bridge'), source: 'mp-page' }),
              keepalive: true
            }).catch(function () {});
          } catch (e) {}
        });
      });
      fetch('/api/chamber-status')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var banner = document.getElementById('mpLiveBanner');
          if (banner && d && (d.commons_status === 'SITTING' || d.commons_status === 'DIVISION')) {
            banner.classList.add('visible');
          }
        })
        .catch(function () {});
    })();
  </script>
${signalScript("mp_view", mp.slug)}
${CF_BEACON}
</body>
</html>
`;
  writeFile(`mp/${mp.slug}/index.html`, mpHtml);
}

// --- 5. /spend/<slug>/index.html (10 Audited Council Pages) ---
const councils = spendDoc.summary?.councils || [];
const txAll = spendDoc.sample_transactions || [];

for (const c of councils) {
  const cTxs = txAll
    .filter((tx) => tx.council_slug === c.slug)
    .sort((a, b) => (Number(b.amount_gbp) || 0) - (Number(a.amount_gbp) || 0))
    .slice(0, 25);

  const canonical = `${DOMAIN}/spend/${c.slug}/`;
  const title = `${c.full_name} Spending Over £500 (${c.period_label}) | Worth Hearing`;
  const description = `Audited ${c.period_label} transparency data for ${c.full_name} (${c.tier}, ${c.region}): ${fmtGbp(c.over_500_gbp)} across ${Number(c.over_500_rows).toLocaleString("en-GB")} £500+ payments reconciled to official CSVs.`;

  const txRows = cTxs
    .map(
      (tx) => `<tr>
        <td>${esc(tx.date)}</td>
        <td><strong>${esc(tx.supplier)}</strong></td>
        <td>${esc(tx.category || tx.service_area || "")}</td>
        <td style="text-align:right;font-family:'IBM Plex Mono',ui-monospace,monospace;white-space:nowrap;">${esc(fmtGbp(tx.amount_gbp, 2))}</td>
      </tr>`
    )
    .join("\n");

  const siblingLinks = councils
    .filter((o) => o.slug !== c.slug)
    .map((o) => `<a class="c-sib" href="/spend/${esc(o.slug)}/">${esc(o.name)}</a>`)
    .join(" ");

  const cHtml = `${baseHead({
    title,
    description,
    canonical,
    ogImage: `${DOMAIN}/og-spend.png`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: `${c.full_name} Spending Over £500 (${c.period_label})`,
      description,
      url: canonical,
      license: "https://creativecommons.org/licenses/by/4.0/",
      creator: { "@type": "Organization", name: "Worth Hearing", url: `${DOMAIN}/` },
      distribution: c.portal_url
        ? [{ "@type": "DataDownload", contentUrl: c.portal_url }]
        : undefined,
    },
    extraHead: `
  <style>
    .c-page { max-width: 1040px; margin: 0 auto; padding: 24px 16px 56px; }
    .c-crumb { font-size: .82rem; color: var(--muted, #9AA5B8); margin-bottom: 12px; }
    .c-crumb a { color: #4EA8A2; text-decoration: none; }
    .c-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 18px 0; }
    .c-kpi { background: var(--surface, #171A22); border: 1px solid var(--border, #262B36); border-radius: 9px; padding: 14px 16px; }
    .c-kpi span { display: block; font-size: .76rem; color: var(--muted, #9AA5B8); }
    .c-kpi strong { display: block; font-size: 1.28rem; margin-top: 4px; font-family: "IBM Plex Mono", ui-monospace, monospace; }
    .c-banner { border: 1px solid rgba(224,109,83,0.5); background: rgba(224,109,83,0.09); border-radius: 9px; padding: 14px 16px; margin: 18px 0; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; align-items: center; }
    .c-banner a { background: #E06D53; color: #FFFFFF; text-decoration: none; padding: 8px 13px; border-radius: 6px; font-size: .85rem; font-weight: 700; }
    .c-table-wrap { overflow-x: auto; background: var(--surface, #171A22); border: 1px solid var(--border, #262B36); border-radius: 10px; }
    table.c-table { width: 100%; border-collapse: collapse; font-size: .88rem; }
    table.c-table th, table.c-table td { padding: 10px 12px; border-bottom: 1px solid var(--border, #262B36); text-align: left; }
    table.c-table th { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: .74rem; text-transform: uppercase; color: var(--muted, #9AA5B8); }
    .c-sibs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .c-sib { font-size: .82rem; padding: 6px 10px; border-radius: 7px; border: 1px solid var(--border, #262B36); text-decoration: none; color: inherit; }
    .c-sib:hover { border-color: #4EA8A2; }
    html[data-theme="light"] .c-crumb a { color: #0F6E6A; }
  </style>`,
  })}
<body>
  <div id="wh-site-header" data-active="spend" data-subtitle="COUNCIL SPEND SPOTLIGHT · AUDITED"></div>
  <main class="c-page">
    <nav class="c-crumb" aria-label="Breadcrumb">
      <a href="/">Worth Hearing</a> / <a href="/spend/">Council Spend Spotlight</a> / <span>${esc(c.name)}</span>
    </nav>

    <div class="eyebrow">${esc(c.tier)} · ${esc(c.region)} · ${esc(c.control_2026)} control</div>
    <h1 style="margin:6px 0 8px;font-size:clamp(1.6rem,3.4vw,2.2rem);">${esc(c.full_name)}</h1>
    <p style="margin:0;color:var(--muted,#9AA5B8);max-width:68ch;">
      Audited transparency spending CSVs covering <strong>${esc(c.period_label)}</strong> (${c.month_count} months).
      ${c.portal_url ? `<a href="${esc(c.portal_url)}" target="_blank" rel="noopener" style="color:#4EA8A2;">Official source dataset ↗</a>` : ""}
    </p>

    <div class="c-kpis">
      <div class="c-kpi"><span>£500+ Total Audited</span><strong>${esc(fmtShortGbp(c.over_500_gbp))}</strong></div>
      <div class="c-kpi"><span>£500+ Payments</span><strong>${Number(c.over_500_rows).toLocaleString("en-GB")}</strong></div>
      <div class="c-kpi"><span>Monthly Average (£500+)</span><strong>${esc(fmtShortGbp(c.monthly_avg_over_500_gbp))}</strong></div>
      <div class="c-kpi"><span>Redacted Rows</span><strong>${Number(c.redacted_rows || 0).toLocaleString("en-GB")}</strong></div>
    </div>

    <div class="c-banner">
      <div><strong>MHCLG consultation open until 8 Feb 2027:</strong> Read the neutral guide on proposals affecting council spending transparency.</div>
      <a href="/action/council-transparency/">Read consultation guide →</a>
    </div>

    <h2 style="margin:22px 0 10px;font-size:1.12rem;">Largest Sampled Supplier Payments</h2>
    <div class="c-table-wrap">
      <table class="c-table">
        <thead>
          <tr><th>Date</th><th>Supplier</th><th>Category</th><th style="text-align:right;">Amount</th></tr>
        </thead>
        <tbody>
${txRows}
        </tbody>
      </table>
    </div>
    <p style="font-size:.82rem;color:var(--muted,#9AA5B8);margin-top:10px;">
      Want to search all 10 audited councils side-by-side? <a href="/spend/" style="color:#4EA8A2;">Open the interactive Council Spend explorer →</a>
    </p>

    <h3 style="margin:24px 0 6px;font-size:.96rem;">Other Audited Councils</h3>
    <div class="c-sibs">${siblingLinks}</div>
  </main>
  <div id="wh-site-footer" data-sources="${esc(c.full_name)} Transparency CSVs (OGL v3.0)"></div>
  <script src="/site-nav.js"></script>
${signalScript("council_view", c.slug)}
${CF_BEACON}
</body>
</html>
`;
  writeFile(`spend/${c.slug}/index.html`, cHtml);
}

// --- 6. Auto-generate public/sitemap.xml ---
const coreUrls = [
  { loc: `${DOMAIN}/`, lastmod: TODAY, changefreq: "daily", priority: "1.0" },
  { loc: `${DOMAIN}/pulse/`, lastmod: TODAY, changefreq: "daily", priority: "0.95" },
  { loc: `${DOMAIN}/spend/`, lastmod: TODAY, changefreq: "weekly", priority: "0.9" },
  { loc: `${DOMAIN}/uk-bill/`, lastmod: "2026-12-17", changefreq: "monthly", priority: "0.9" },
  { loc: `${DOMAIN}/tools/grid-curtailment/`, lastmod: TODAY, changefreq: "weekly", priority: "0.9" },
  { loc: `${DOMAIN}/tracker/`, lastmod: TODAY, changefreq: "weekly", priority: "0.95" },
  { loc: `${DOMAIN}/action/`, lastmod: TODAY, changefreq: "weekly", priority: "0.9" },
  { loc: `${DOMAIN}/action/nhs-pension-2027/`, lastmod: TODAY, changefreq: "weekly", priority: "0.9" },
  { loc: `${DOMAIN}/action/crown-hosting/`, lastmod: TODAY, changefreq: "weekly", priority: "0.9" },
  { loc: `${DOMAIN}/action/council-transparency/`, lastmod: TODAY, changefreq: "weekly", priority: "0.9" },
  { loc: `${DOMAIN}/embed/`, lastmod: "2026-12-26", changefreq: "monthly", priority: "0.8" },
  { loc: `${DOMAIN}/embed/grid/`, lastmod: "2026-12-26", changefreq: "monthly", priority: "0.6" },
  { loc: `${DOMAIN}/links/`, lastmod: TODAY, changefreq: "weekly", priority: "0.85" },
  { loc: `${DOMAIN}/mp/`, lastmod: TODAY, changefreq: "weekly", priority: "0.9" },
];

const councilUrls = councils.map((c) => ({
  loc: `${DOMAIN}/spend/${c.slug}/`,
  lastmod: TODAY,
  changefreq: "monthly",
  priority: "0.75",
}));

const mpUrls = mpsWithSlugs.map((mp) => ({
  loc: `${DOMAIN}/mp/${mp.slug}/`,
  lastmod: TODAY,
  changefreq: "weekly",
  priority: "0.7",
}));

const allUrls = [...coreUrls, ...councilUrls, ...mpUrls];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls
  .map(
    (u) => `  <url>
    <loc>${esc(u.loc)}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
writeFile("sitemap.xml", sitemapXml);

console.log(
  JSON.stringify({
    ok: true,
    mp_pages: mpsWithSlugs.length,
    council_pages: councils.length,
    sitemap_urls: allUrls.length,
  })
);
