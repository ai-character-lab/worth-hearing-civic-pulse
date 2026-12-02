import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCivicPulse, fetchBillPublications } from "./parliament.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");
const PORT = Number(process.env.PORT || 8080);
const CACHE_TTL_MS = 5 * 60 * 1000;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};

let pulseCache = { expiresAt: 0, payload: null };

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

export async function handleRequest(req, res) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  if (url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      service: "worth-hearing-civic-pulse",
      runtime: "node-cloud-run",
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (url.pathname === "/api/pulse") {
    const bypass = url.searchParams.get("refresh") === "1";
    const now = Date.now();
    if (!bypass && pulseCache.payload && pulseCache.expiresAt > now) {
      sendJson(res, 200, pulseCache.payload, { "X-Pulse-Cache": "HIT" });
      return;
    }
    const payload = await buildCivicPulse(fetch, now);
    pulseCache = { expiresAt: now + CACHE_TTL_MS, payload };
    sendJson(res, 200, payload, {
      "Cache-Control": "public, max-age=300",
      "X-Pulse-Cache": bypass ? "BYPASS" : "MISS",
    });
    return;
  }

  const pubMatch = url.pathname.match(/^\/api\/bill\/(\d+)\/publications$/);
  if (pubMatch) {
    try {
      const data = await fetchBillPublications(pubMatch[1], fetch);
      sendJson(res, 200, data, { "Cache-Control": "public, max-age=600" });
    } catch (err) {
      sendJson(res, 502, { error: err.message || "Failed to fetch publications" });
    }
    return;
  }

  const relPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(PUBLIC_DIR, safePath);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const body = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      sendJson(res, 500, { error: err.message || "Internal server error" });
    });
  });
  server.listen(PORT, () => {
    console.log(`Worth Hearing Civic Pulse listening on http://localhost:${PORT}`);
  });
}
