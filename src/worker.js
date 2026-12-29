import { buildCivicPulse, fetchBillPublications } from "./parliament.js";
import { parseYouTubeFeed, YOUTUBE_FEED_URL, YOUTUBE_CHANNEL_URL } from "./youtube.js";

const CACHE_TTL_SECONDS = 300; // 5-minute edge cache
const VIDEO_CACHE_TTL_SECONDS = 1800; // 30-minute edge cache
const WH_ALLOWED_EVENTS = new Set([
  "action_view",
  "consult_click",
  "mp_contact_click",
  "petition_click",
  "tracker_view",
  "embed_view",
  "waitlist_signup",
  "mp_view",
  "council_view",
  "links_click",
  "live_bridge_click",
  "personal_check_use",
  "tool_interact",
]);
const LIVE_STREAM_URL = "https://www.youtube.com/watch?v=Yw3fS8j08SE";
const WH_ALLOWED_TIERS = new Set(["weekly_briefing", "outcome_alert", "watchdog_pro", "both"]);
const WH_ALLOWED_ORGS = new Set(["citizen", "charity", "media", "trade_body", "business", "council", "academic", "other"]);
const WH_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const WH_BOT_UA_RE = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|headless|curl|wget|python-requests/i;
const FALLBACK_GRID = {
  intensity_g_co2: 57,
  index_label: "low",
  wind_pct: 65.4,
  gas_pct: 8.9,
  scotland_wind_pct: 84.1,
  scotland_intensity: 0,
  updated_at: "2026-12-25T22:30:00Z",
  source_mode: "cached_fallback",
};

function extractFuelPct(mix, fuel) {
  if (!Array.isArray(mix)) return null;
  const row = mix.find((m) => m && m.fuel === fuel);
  return row && Number.isFinite(Number(row.perc)) ? Math.round(Number(row.perc) * 10) / 10 : null;
}

async function fetchGridJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "WorthHearingWeb/1.0 (+https://worthhearing.co.uk)" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function handleGrid(url, ctx) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(`${url.origin}/api/grid`, { method: "GET" });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const [intensityRes, genRes, scotRes] = await Promise.allSettled([
    fetchGridJson("https://api.carbonintensity.org.uk/intensity"),
    fetchGridJson("https://api.carbonintensity.org.uk/generation"),
    fetchGridJson("https://api.carbonintensity.org.uk/regional/scotland"),
  ]);

  let anyLive = false;
  let intensity = FALLBACK_GRID.intensity_g_co2;
  let indexLabel = FALLBACK_GRID.index_label;
  let windPct = FALLBACK_GRID.wind_pct;
  let gasPct = FALLBACK_GRID.gas_pct;
  let scotWindPct = FALLBACK_GRID.scotland_wind_pct;
  let scotIntensity = FALLBACK_GRID.scotland_intensity;
  let updatedAt = FALLBACK_GRID.updated_at;

  if (intensityRes.status === "fulfilled") {
    const row = intensityRes.value?.data?.[0];
    const actual = row?.intensity?.actual ?? row?.intensity?.forecast;
    if (Number.isFinite(Number(actual))) {
      intensity = Math.round(Number(actual));
      indexLabel = String(row?.intensity?.index || indexLabel);
      updatedAt = row?.to || row?.from || new Date().toISOString();
      anyLive = true;
    }
  }
  if (genRes.status === "fulfilled") {
    const mix = genRes.value?.data?.generationmix;
    const w = extractFuelPct(mix, "wind");
    const g = extractFuelPct(mix, "gas");
    if (w !== null) { windPct = w; anyLive = true; }
    if (g !== null) { gasPct = g; anyLive = true; }
  }
  if (scotRes.status === "fulfilled") {
    const scot = scotRes.value?.data?.[0]?.data?.[0];
    const sw = extractFuelPct(scot?.generationmix, "wind");
    const si = scot?.intensity?.forecast;
    if (sw !== null) { scotWindPct = sw; anyLive = true; }
    if (Number.isFinite(Number(si))) { scotIntensity = Math.round(Number(si)); anyLive = true; }
  }

  const res = jsonResponse(
    {
      intensity_g_co2: intensity,
      index_label: indexLabel,
      wind_pct: windPct,
      gas_pct: gasPct,
      scotland_wind_pct: scotWindPct,
      scotland_intensity: scotIntensity,
      updated_at: anyLive ? new Date(updatedAt).toISOString().replace(".000Z", "Z") : updatedAt,
      source_mode: anyLive ? "live" : "cached_fallback",
    },
    200,
    { "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}` }
  );
  if (cache && ctx?.waitUntil) {
    ctx.waitUntil(cache.put(cacheKey, res.clone()));
  }
  return res;
}

function parseCommonsAnnunciator(payload) {
  const slides = Array.isArray(payload?.slides) ? payload.slides : [];
  const textLines = [];
  for (const slide of slides) {
    const lines = [...(slide?.lines ?? [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    for (const ln of lines) {
      const txt = String(ln?.content || "").replace(/\s+/g, " ").trim();
      if (txt) textLines.push(txt);
    }
  }
  const combined = textLines.join(" · ").trim();
  const isDivision = /\bDIVISION\b/i.test(combined);
  const isAdjourned =
    !combined ||
    Boolean(payload?.annunciatorDisabled) ||
    /\b(HOUSE ADJOURNED|ADJOURNED|WILL SIT|NOT SITTING|NO SITTING)\b/i.test(combined);

  let commonsStatus = "SITTING";
  if (isDivision) commonsStatus = "DIVISION";
  else if (isAdjourned) commonsStatus = "ADJOURNED";

  return {
    commons_status: commonsStatus,
    heading: (textLines[0] || "House of Commons").slice(0, 72),
  };
}

async function handleChamberStatus(url, ctx) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(`${url.origin}/api/chamber-status`, { method: "GET" });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  let status = { commons_status: "ADJOURNED", heading: "House of Commons" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch("https://now-api.parliament.uk/api/Message/message/CommonsMain/current", {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "WorthHearingWeb/1.0 (+https://worthhearing.co.uk)" },
    });
    if (res.ok) {
      const payload = await res.json();
      status = parseCommonsAnnunciator(payload);
    }
  } catch {
    // Fail open to ADJOURNED
  } finally {
    clearTimeout(timer);
  }

  const response = jsonResponse(
    {
      commons_status: status.commons_status,
      heading: status.heading,
      live_stream_url: LIVE_STREAM_URL,
      checked_at: new Date().toISOString(),
    },
    200,
    { "Cache-Control": "public, max-age=60, s-maxage=60" }
  );
  if (cache && ctx?.waitUntil) {
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return response;
}

function resolveCorsOrigin(request) {
  const origin = request?.headers?.get("Origin") || "";
  if (!origin) return "";
  try {
    const parsed = new URL(origin);
    const reqOrigin = new URL(request.url).origin;
    if (
      parsed.origin === reqOrigin ||
      parsed.origin === "https://worthhearing.co.uk" ||
      parsed.origin === "https://www.worthhearing.co.uk" ||
      (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
    ) {
      return parsed.origin;
    }
  } catch {}
  return "";
}

function jsonResponse(data, status = 200, extraHeaders = {}, request = null) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  };
  const allowOrigin = request ? resolveCorsOrigin(request) : "";
  if (allowOrigin) {
    headers["Access-Control-Allow-Origin"] = allowOrigin;
    headers["Vary"] = "Origin";
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      const allowOrigin = resolveCorsOrigin(request);
      if (!allowOrigin) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": allowOrigin,
          "Vary": "Origin",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    // Legacy subdomain redirect: pulse.worthhearing.co.uk/ -> worthhearing.co.uk/pulse/
    if (url.hostname === "pulse.worthhearing.co.uk" && (url.pathname === "/" || url.pathname === "")) {
      return Response.redirect(`https://worthhearing.co.uk/pulse/${url.search}`, 301);
    }

    // Canonical 301: www -> apex and http -> https in a single hop
    if (
      url.hostname === "www.worthhearing.co.uk" ||
      (url.hostname === "worthhearing.co.uk" && url.protocol === "http:")
    ) {
      const target = new URL(request.url);
      target.protocol = "https:";
      target.hostname = "worthhearing.co.uk";
      return Response.redirect(target.toString(), 301);
    }
    if (url.hostname === "pulse.worthhearing.co.uk" && url.protocol === "http:") {
      const target = new URL(request.url);
      target.protocol = "https:";
      return Response.redirect(target.toString(), 301);
    }

    // Backward-compatible redirect: /cabinet/ -> / (preserving ?mp= and ?a=&b= QR deep-links)
    if (url.pathname === "/cabinet" || url.pathname === "/cabinet/" || url.pathname === "/cabinet/index.html") {
      return Response.redirect(`${url.origin}/${url.search}`, 301);
    }

    // Short vanity redirects for spoken/caption links (preserving query strings)
    const SHORT_REDIRECTS = {
      "/grid": "/tools/grid-curtailment/",
      "/grid/": "/tools/grid-curtailment/",
      "/nhs": "/action/nhs-pension-2027/",
      "/nhs/": "/action/nhs-pension-2027/",
      "/council": "/action/council-transparency/",
      "/council/": "/action/council-transparency/",
      "/crown": "/action/crown-hosting/",
      "/crown/": "/action/crown-hosting/",
    };
    if (Object.prototype.hasOwnProperty.call(SHORT_REDIRECTS, url.pathname)) {
      return Response.redirect(`${url.origin}${SHORT_REDIRECTS[url.pathname]}${url.search}`, 301);
    }

    // Temporary 302 redirect so future livestream Video ID rotations never stick in browser cache
    if (url.pathname === "/live" || url.pathname === "/live/") {
      return Response.redirect(LIVE_STREAM_URL, 302);
    }

    if (url.pathname === "/api/chamber-status") {
      return handleChamberStatus(url, ctx);
    }

    if (url.pathname === "/api/grid") {
      return handleGrid(url, ctx);
    }

    if (url.pathname === "/api/signal" && request.method === "POST") {
      if (!env?.DB) return new Response(null, { status: 204 });
      const ua = request.headers.get("User-Agent") || "";
      if (WH_BOT_UA_RE.test(ua)) return new Response(null, { status: 204 });
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Invalid JSON" }, 400);
      }
      const eventType = String(body?.event_type || "").trim();
      const targetKey = String(body?.target_key || "").trim().slice(0, 120);
      const source = String(body?.source || "direct").trim().slice(0, 60) || "direct";
      if (!WH_ALLOWED_EVENTS.has(eventType) || !targetKey) {
        return jsonResponse({ error: "Invalid signal" }, 400);
      }
      const day = new Date().toISOString().slice(0, 10);
      await env.DB.prepare(
        `INSERT INTO site_signals (day, event_type, target_key, source, count)
         VALUES (?1, ?2, ?3, ?4, 1)
         ON CONFLICT(day, event_type, target_key, source) DO UPDATE SET count = count + 1`
      )
        .bind(day, eventType, targetKey, source)
        .run();
      return new Response(null, { status: 204 });
    }

    if (url.pathname === "/api/waitlist" && request.method === "POST") {
      if (!env?.DB) return jsonResponse({ error: "Signup database not yet connected" }, 503);
      const origin = request.headers.get("Origin") || "";
      if (origin && !resolveCorsOrigin(request)) {
        return jsonResponse({ error: "Invalid request origin" }, 403);
      }
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Invalid JSON" }, 400);
      }
      if (String(body?.company_url || "").trim() !== "") {
        return jsonResponse({ ok: true, message: "Thank you." }, 200);
      }
      const email = String(body?.email || "").trim().toLowerCase().slice(0, 160);
      if (!WH_EMAIL_RE.test(email)) {
        return jsonResponse({ error: "Please enter a valid email address." }, 400);
      }
      const tierRaw = String(body?.interest_tier || "weekly_briefing").toLowerCase();
      const tier = WH_ALLOWED_TIERS.has(tierRaw) ? tierRaw : "weekly_briefing";
      const orgRaw = String(body?.org_type || "citizen").toLowerCase();
      const org = WH_ALLOWED_ORGS.has(orgRaw) ? orgRaw : "citizen";
      const topics = String(body?.topics_interest || "").trim().slice(0, 200);
      const srcPage = String(body?.source_page || "/").trim().slice(0, 120);
      const srcRaw = String(body?.source || "web").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || "web";
      const signalTarget = (topics || tier).slice(0, 120);
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO briefing_waitlist (email, interest_tier, org_type, topics_interest, source_page, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(email) DO UPDATE SET
           interest_tier = excluded.interest_tier,
           org_type = excluded.org_type,
           topics_interest = excluded.topics_interest,
           source_page = excluded.source_page`
      )
        .bind(email, tier, org, topics, srcPage, now)
        .run();
      const day = now.slice(0, 10);
      await env.DB.prepare(
        `INSERT INTO site_signals (day, event_type, target_key, source, count)
         VALUES (?1, 'waitlist_signup', ?2, ?3, 1)
         ON CONFLICT(day, event_type, target_key, source) DO UPDATE SET count = count + 1`
      )
        .bind(day, signalTarget, srcRaw)
        .run();
      const confirmMsg = tier === "outcome_alert"
        ? "Alert set. We'll email you a single neutral update when the official outcome or next milestone drops (zero spam, unsubscribe anytime)."
        : "You're on the list — we'll email you neutral primary-source briefings as they publish (zero spam, unsubscribe anytime).";
      return jsonResponse({
        ok: true,
        message: confirmMsg,
      }, 200, {}, request);
    }

    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        service: "worth-hearing-civic-pulse",
        runtime: "cloudflare-workers",
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === "/api/videos") {
      const bypass = false;
      const cacheKey = new Request(`${url.origin}/api/videos`, { method: "GET" });
      const cache = typeof caches !== "undefined" ? caches.default : null;

      if (!bypass && cache) {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const hit = new Response(cached.body, cached);
          hit.headers.set("X-Videos-Cache", "HIT");
          return hit;
        }
      }

      try {
        const r = await fetch(YOUTUBE_FEED_URL, {
          headers: { "User-Agent": "WorthHearingWeb/1.0 (+https://worthhearing.co.uk)" },
        });
        if (!r.ok) throw new Error(`YouTube RSS HTTP ${r.status}`);
        const xml = await r.text();
        const videos = parseYouTubeFeed(xml, 8);
        const res = jsonResponse(
          {
            updatedAt: new Date().toISOString(),
            channelUrl: YOUTUBE_CHANNEL_URL,
            count: videos.length,
            videos,
          },
          200,
          {
            "Cache-Control": `public, max-age=${VIDEO_CACHE_TTL_SECONDS}`,
            "X-Videos-Cache": bypass ? "BYPASS" : "MISS",
          }
        );
        if (cache && ctx?.waitUntil) {
          ctx.waitUntil(cache.put(cacheKey, res.clone()));
        }
        return res;
      } catch (err) {
        return jsonResponse(
          {
            updatedAt: new Date().toISOString(),
            channelUrl: YOUTUBE_CHANNEL_URL,
            count: 0,
            videos: [],
            error: err.message || "YouTube feed unavailable",
          },
          200,
          { "Cache-Control": "public, max-age=120" }
        );
      }
    }

    if (url.pathname === "/api/pulse") {
      const bypass = false;
      const cacheKey = new Request(`${url.origin}/api/pulse`, { method: "GET" });
      const cache = typeof caches !== "undefined" ? caches.default : null;

      if (!bypass && cache) {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const hit = new Response(cached.body, cached);
          hit.headers.set("X-Pulse-Cache", "HIT");
          return hit;
        }
      }

      const payload = await buildCivicPulse(fetch);
      const res = jsonResponse(payload, 200, {
        "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}`,
        "X-Pulse-Cache": bypass ? "BYPASS" : "MISS",
      });

      if (cache && ctx?.waitUntil) {
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
      }
      return res;
    }

    const pubMatch = url.pathname.match(/^\/api\/bill\/(\d+)\/publications$/);
    if (pubMatch) {
      try {
        const data = await fetchBillPublications(pubMatch[1], fetch);
        return jsonResponse(data, 200, {
          "Cache-Control": "public, max-age=600",
        });
      } catch (err) {
        return jsonResponse({ error: err.message || "Failed to fetch publications" }, 502);
      }
    }

    if (url.pathname === "/api/cabinet") {
      try {
        const r = await fetch("https://members-api.parliament.uk/api/Posts/GovernmentPosts?skip=0&take=50");
        const raw = await r.json();
        const items = Array.isArray(raw) ? raw : (raw.items || raw.value || []);
        const ministers = items
          .map((it) => {
            const v = it.value || it;
            const holder = (v.postHolders || [])[0]?.member?.value;
            if (!holder) return null;
            return {
              postId: v.id,
              role: v.name,
              shortRole: v.hansardName || v.name,
              id: holder.id,
              name: holder.nameDisplayAs,
              party: holder.latestParty?.abbreviation || holder.latestParty?.name || "Lab",
              partyColor: holder.latestParty?.backgroundColour ? `#${holder.latestParty.backgroundColour}` : "#E4003B",
              seat: holder.latestHouseMembership?.membershipFrom || "",
              seatId: holder.latestHouseMembership?.membershipFromId || null,
              thumb: holder.thumbnailUrl || "",
            };
          })
          .filter(Boolean);
        return jsonResponse({ updatedAt: new Date().toISOString(), count: ministers.length, ministers }, 200, {
          "Cache-Control": "public, max-age=3600",
        });
      } catch (err) {
        return jsonResponse({ error: err.message || "Cabinet fetch failed" }, 502);
      }
    }

    const mpMatch = url.pathname.match(/^\/api\/mp\/(\d+)$/);
    if (mpMatch) {
      const id = mpMatch[1];
      try {
        const [mRes, vRes, iRes] = await Promise.all([
          fetch(`https://members-api.parliament.uk/api/Members/${id}`).then((r) => r.json()).catch(() => null),
          fetch(`https://commonsvotes-api.parliament.uk/data/divisions.json/membervoting?queryParameters.memberId=${id}&queryParameters.take=12`).then((r) => r.json()).catch(() => []),
          fetch(`https://interests-api.parliament.uk/api/v1/Interests?MemberId=${id}&Take=8`).then((r) => r.json()).catch(() => null),
        ]);
        const mv = mRes?.value || {};
        const seatId = mv.latestHouseMembership?.membershipFromId;
        let election = null;
        if (seatId) {
          const eRes = await fetch(`https://members-api.parliament.uk/api/Location/Constituency/${seatId}/ElectionResult/Latest`).then((r) => r.json()).catch(() => null);
          const ev = eRes?.value;
          if (ev) {
            const totalVotes = (ev.candidates || []).reduce((a, c) => a + (c.votes || 0), 0);
            const candidates = (ev.candidates || [])
              .slice()
              .sort((a, b) => (b.votes || 0) - (a.votes || 0))
              .slice(0, 5)
              .map((c) => ({
                name: c.name || "",
                party: c.party?.abbreviation || c.party?.name || "Ind",
                partyName: c.party?.name || "Independent",
                color: c.party?.backgroundColour ? `#${c.party.backgroundColour}` : "#64748B",
                votes: c.votes || 0,
                pct: totalVotes > 0 ? Number(((c.votes / totalVotes) * 100).toFixed(1)) : Number(((c.voteShare || 0) * 100).toFixed(1)),
              }));
            election = {
              title: ev.electionTitle || "2024 General Election",
              result: ev.result || "",
              majority: ev.majority ?? null,
              turnout: ev.turnout ?? null,
              electorate: ev.electorate ?? null,
              turnoutPct: ev.electorate > 0 ? Number(((ev.turnout / ev.electorate) * 100).toFixed(1)) : null,
              runnerUp: candidates[1]?.partyName || null,
              candidates,
            };
          }
        }
        const votes = (Array.isArray(vRes) ? vRes : []).map((v) => ({
          id: v.PublishedDivision?.DivisionId,
          title: v.PublishedDivision?.Title || "Division",
          date: String(v.PublishedDivision?.Date || "").slice(0, 10),
          aye: Boolean(v.MemberVotedAye),
          ayeCount: v.PublishedDivision?.AyeCount ?? 0,
          noCount: v.PublishedDivision?.NoCount ?? 0,
        }));
        const interests = {
          total: Number(iRes?.totalResults ?? 0),
          items: (iRes?.items || []).map((it) => ({
            category: it.category?.name || "Registered Interest",
            summary: it.summary || "",
          })),
        };
        return jsonResponse({
          id: mv.id || Number(id),
          name: mv.nameDisplayAs || "",
          party: mv.latestParty?.name || "",
          partyAbbr: mv.latestParty?.abbreviation || "",
          partyColor: mv.latestParty?.backgroundColour ? `#${mv.latestParty.backgroundColour}` : "#64748B",
          seat: mv.latestHouseMembership?.membershipFrom || "",
          thumb: mv.thumbnailUrl || "",
          election,
          votes,
          interests,
        }, 200, { "Cache-Control": "public, max-age=1800" });
      } catch (err) {
        return jsonResponse({ error: err.message || "MP fetch failed" }, 502);
      }
    }

    if (url.pathname === "/api/compare") {
      const a = url.searchParams.get("a");
      const b = url.searchParams.get("b");
      if (!a || !b || !/^\d+$/.test(a) || !/^\d+$/.test(b)) {
        return jsonResponse({ error: "Provide numeric ?a=<id>&b=<id>" }, 400);
      }
      try {
        const [vA, vB, iA, iB] = await Promise.all([
          fetch(`https://commonsvotes-api.parliament.uk/data/divisions.json/membervoting?queryParameters.memberId=${a}&queryParameters.take=30`).then((r) => r.json()).catch(() => []),
          fetch(`https://commonsvotes-api.parliament.uk/data/divisions.json/membervoting?queryParameters.memberId=${b}&queryParameters.take=30`).then((r) => r.json()).catch(() => []),
          fetch(`https://interests-api.parliament.uk/api/v1/Interests?MemberId=${a}&Take=1`).then((r) => r.json()).catch(() => null),
          fetch(`https://interests-api.parliament.uk/api/v1/Interests?MemberId=${b}&Take=1`).then((r) => r.json()).catch(() => null),
        ]);
        const mapA = new Map();
        for (const v of Array.isArray(vA) ? vA : []) {
          const did = v.PublishedDivision?.DivisionId;
          if (did != null) mapA.set(did, v);
        }
        const shared = [];
        let agreed = 0;
        for (const v of Array.isArray(vB) ? vB : []) {
          const did = v.PublishedDivision?.DivisionId;
          if (did != null && mapA.has(did)) {
            const va = mapA.get(did);
            const same = Boolean(va.MemberVotedAye) === Boolean(v.MemberVotedAye);
            if (same) agreed++;
            shared.push({
              id: did,
              title: v.PublishedDivision?.Title || "Division",
              date: String(v.PublishedDivision?.Date || "").slice(0, 10),
              aAye: Boolean(va.MemberVotedAye),
              bAye: Boolean(v.MemberVotedAye),
              agreed: same,
            });
          }
        }
        return jsonResponse({
          a: Number(a),
          b: Number(b),
          sharedCount: shared.length,
          agreedCount: agreed,
          agreePct: shared.length > 0 ? Math.round((agreed / shared.length) * 100) : null,
          interestsA: Number(iA?.totalResults ?? 0),
          interestsB: Number(iB?.totalResults ?? 0),
          shared: shared.slice(0, 15),
        }, 200, { "Cache-Control": "public, max-age=1800" });
      } catch (err) {
        return jsonResponse({ error: err.message || "Compare failed" }, 502);
      }
    }

    if (env?.ASSETS) {
      const assetResp = await env.ASSETS.fetch(request);
      if (url.pathname.startsWith("/embed/")) {
        const h = new Headers(assetResp.headers);
        h.delete("X-Frame-Options");
        h.set("Content-Security-Policy", "frame-ancestors *");
        return new Response(assetResp.body, { status: assetResp.status, statusText: assetResp.statusText, headers: h });
      }
      return assetResp;
    }

    return new Response("Not Found", { status: 404 });
  },
};
