import { buildCivicPulse, fetchBillPublications } from "./parliament.js";

const CACHE_TTL_SECONDS = 300; // 5-minute edge cache

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        service: "worth-hearing-civic-pulse",
        runtime: "cloudflare-workers",
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === "/api/pulse") {
      const bypass = url.searchParams.get("refresh") === "1";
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

    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
