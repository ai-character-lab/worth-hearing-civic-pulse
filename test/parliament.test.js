import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  classifyTopics,
  stripHtml,
  stageProgress,
  normaliseBills,
  normaliseCommonsDivisions,
  normaliseLordsDivisions,
  normalisePetitions,
  buildCivicPulse,
} from "../src/parliament.js";
import worker from "../src/worker.js";
import { parseYouTubeFeed } from "../src/youtube.js";

test("classifyTopics assigns accurate UK civic tags", () => {
  assert.deepEqual(classifyTopics("Finance Bill Committee: New Clause 24"), ["Economy & Tax"]);
  assert.deepEqual(classifyTopics("Courts and Tribunals Bill"), ["Justice & Courts"]);
  assert.deepEqual(classifyTopics("Do not extend the BBC licence fee to streaming services"), ["Media & Tech"]);
  assert.deepEqual(classifyTopics("Miscellaneous administrative order"), ["General"]);
});

test("stripHtml removes markup and decodes basic entities", () => {
  assert.equal(
    stripHtml("<p>Lord Wolfson moved amendment 40 &amp; clause 16.</p>"),
    "Lord Wolfson moved amendment 40 & clause 16."
  );
});

test("stageProgress maps Parliamentary stages cleanly", () => {
  assert.equal(stageProgress("2nd reading", "2R", false).index, 1);
  assert.equal(stageProgress("Committee stage", "CS", false).index, 2);
  assert.equal(stageProgress("Royal Assent", "RA", true).index, 5);
});

test("normaliseBills computes upcoming sitting countdown and score", () => {
  const nowMs = Date.parse("2026-12-02T10:00:00Z");
  const bills = normaliseBills(
    {
      items: [
        {
          billId: 4202,
          shortTitle: "National Police Chiefs' Council (Guidance) Bill",
          currentHouse: "Commons",
          originatingHouse: "Commons",
          lastUpdate: "2026-12-02T09:24:15Z",
          isAct: false,
          isDefeated: false,
          currentStage: {
            description: "2nd reading",
            abbreviation: "2R",
            stageSittings: [{ date: "2026-12-04T00:00:00Z" }],
          },
        },
      ],
    },
    nowMs
  );
  assert.equal(bills.length, 1);
  assert.equal(bills[0].daysToSitting, 2);
  assert.equal(bills[0].url, "https://bills.parliament.uk/bills/4202");
  assert.ok(bills[0].topics.includes("Justice & Courts"));
});

test("normaliseCommonsDivisions & normaliseLordsDivisions flag defeats and close margins", () => {
  const commons = normaliseCommonsDivisions([
    {
      DivisionId: 2511,
      Number: 151,
      Title: "Finance Bill Committee: New Clause 24",
      Date: "2026-12-01T19:17:00",
      AyeCount: 210,
      NoCount: 225,
      AyeTellers: [{ Name: "Claire Young", Party: "Liberal Democrat", PartyAbbreviation: "LD", PartyColour: "fc7d0b" }],
      NoTellers: [],
    },
  ]);
  assert.equal(commons[0].margin, 15);
  assert.equal(commons[0].isClose, true);
  assert.equal(commons[0].ayeTellers[0].colour, "#fc7d0b");

  const lords = normaliseLordsDivisions([
    {
      divisionId: 3750,
      number: 5,
      title: "Courts and Tribunals Bill",
      isGovernmentWin: false,
      authoritativeContentCount: 145,
      authoritativeNotContentCount: 120,
      amendmentMotionNotes: "<p>Amendment 40 carried.</p>",
    },
  ]);
  assert.equal(lords[0].govDefeat, true);
  assert.ok(lords[0].score >= 80);
});

test("normalisePetitions calculates 10k/100k thresholds", () => {
  const nowMs = Date.parse("2026-12-02T10:00:00Z");
  const pets = normalisePetitions(
    {
      data: [
        {
          id: 769762,
          attributes: {
            action: "Do not extend the BBC licence fee to streaming services",
            background: "Public concern over licence fee scope.",
            signature_count: 945543,
            closing_date: "2026-12-11",
          },
        },
      ],
    },
    nowMs
  );
  assert.equal(pets[0].hasDebateThreshold, true);
  assert.equal(pets[0].pctOf100k, 100);
  assert.equal(pets[0].daysLeft, 9);
});

test("buildCivicPulse degrades gracefully if one upstream API fails", async () => {
  const fakeFetch = async (url) => {
    if (url.includes("lordsvotes-api")) {
      throw new Error("Upstream timeout");
    }
    if (url.includes("bills-api")) {
      return { ok: true, json: async () => ({ items: [] }) };
    }
    if (url.includes("commonsvotes-api")) {
      return { ok: true, json: async () => [] };
    }
    return { ok: true, json: async () => ({ data: [] }) };
  };

  const pulse = await buildCivicPulse(fakeFetch, Date.parse("2026-12-02T10:00:00Z"));
  assert.equal(pulse.errors.length, 1);
  assert.match(pulse.errors[0], /Lords Votes API/);
  assert.ok(Array.isArray(pulse.radar));
});

test("Cloudflare Worker /api/health returns 200 OK JSON", async () => {
  const res = await worker.fetch(new Request("https://worth-hearing-pulse.workers.dev/api/health"), {}, {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.runtime, "cloudflare-workers");
});

test("parseYouTubeFeed extracts Shorts and 16:9 videos cleanly", () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
    <entry>
      <yt:videoId>m5bTsSb8oj4</yt:videoId>
      <title>Defence Spend &amp; NATO #Shorts</title>
      <link rel="alternate" href="https://www.youtube.com/shorts/m5bTsSb8oj4"/>
      <published>2026-12-17T12:32:04+00:00</published>
      <media:group>
        <media:thumbnail url="https://i2.ytimg.com/vi/m5bTsSb8oj4/hqdefault.jpg"/>
        <media:statistics views="1025"/>
      </media:group>
    </entry>
    <entry>
      <yt:videoId>abc123XYZ99</yt:videoId>
      <title>Full Commons Debate: Energy &amp; Bills</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=abc123XYZ99"/>
      <published>2026-12-16T18:30:00+00:00</published>
      <media:group>
        <media:thumbnail url="https://i2.ytimg.com/vi/abc123XYZ99/hqdefault.jpg"/>
        <media:statistics views="4200"/>
      </media:group>
    </entry>
  </feed>`;
  const videos = parseYouTubeFeed(sampleXml, 6);
  assert.equal(videos.length, 2);
  assert.equal(videos[0].id, "m5bTsSb8oj4");
  assert.equal(videos[0].title, "Defence Spend & NATO #Shorts");
  assert.equal(videos[0].isShort, true);
  assert.equal(videos[0].views, 1025);
  assert.equal(videos[1].isShort, false);
  assert.equal(videos[1].views, 4200);
});

test("Cloudflare Worker preserves QR query params on /cabinet/ -> / redirect", async () => {
  const res = await worker.fetch(new Request("https://worthhearing.co.uk/cabinet/?mp=4514"), {}, {});
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "https://worthhearing.co.uk/?mp=4514");
});

test("Cloudflare Worker redirects pulse.worthhearing.co.uk/ to /pulse/", async () => {
  const res = await worker.fetch(new Request("https://pulse.worthhearing.co.uk/"), {}, {});
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "https://worthhearing.co.uk/pulse/");
});

test("POST /api/waitlist accepts outcome_alert and skips DB on honeypot", async () => {
  const calls = [];
  const mockDb = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              calls.push({ sql, args });
              return { success: true };
            },
          };
        },
      };
    },
  };

  const req = new Request("https://worthhearing.co.uk/api/waitlist", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://worthhearing.co.uk" },
    body: JSON.stringify({
      email: "reader@example.org.uk",
      interest_tier: "outcome_alert",
      org_type: "citizen",
      topics_interest: "nhs-pension-2027",
      source_page: "/action/nhs-pension-2027/",
      company_url: "",
    }),
  });
  const res = await worker.fetch(req, { DB: mockDb }, {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.match(body.message, /Alert set/i);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].args[1], "outcome_alert");
  assert.equal(calls[0].args[3], "nhs-pension-2027");
  assert.equal(calls[0].args[4], "/action/nhs-pension-2027/");
  assert.equal(calls[1].args[1], "nhs-pension-2027");
  assert.equal(calls[1].args[2], "web");

  calls.length = 0;
  const srcReq = new Request("https://worthhearing.co.uk/api/waitlist", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://worthhearing.co.uk" },
    body: JSON.stringify({
      email: "press@example.org.uk",
      interest_tier: "outcome_alert",
      org_type: "media",
      topics_interest: "crown-hosting",
      source_page: "/action/crown-hosting/",
      source: "outreach-media",
      company_url: "",
    }),
  });
  const srcRes = await worker.fetch(srcReq, { DB: mockDb }, {});
  assert.equal(srcRes.status, 200);
  assert.equal(calls[1].args[1], "crown-hosting");
  assert.equal(calls[1].args[2], "outreach-media");

  calls.length = 0;
  const hpReq = new Request("https://worthhearing.co.uk/api/waitlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "bot@example.com",
      interest_tier: "outcome_alert",
      company_url: "https://spam.example",
    }),
  });
  const hpRes = await worker.fetch(hpReq, { DB: mockDb }, {});
  assert.equal(hpRes.status, 200);
  assert.equal(calls.length, 0);
});

test("all full public HTML pages mount wh-site-header and wh-site-footer", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const publicDir = path.join(testDir, "..", "public");
  const pages = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name === "index.html") {
        const rel = path.relative(publicDir, fullPath).replaceAll(path.sep, "/");
        if (rel !== "embed/grid/index.html") {
          pages.push({ rel, fullPath });
        }
      }
    }
  }

  walk(publicDir);
  assert.ok(pages.length > 0, "Expected at least one public HTML page");

  for (const { rel, fullPath } of pages) {
    const html = fs.readFileSync(fullPath, "utf8");
    assert.match(html, /\/site-nav\.css/, `${rel} must load /site-nav.css`);
    assert.match(html, /\/site-nav\.js/, `${rel} must load /site-nav.js`);
    assert.match(html, /id="wh-site-header"/, `${rel} must contain id="wh-site-header"`);
    assert.match(html, /id="wh-site-footer"/, `${rel} must contain id="wh-site-footer"`);
    assert.doesNotMatch(html, /id="wh-nav-mount"/, `${rel} must not use legacy id="wh-nav-mount"`);
  }
});

test("short vanity redirects preserve query strings", async () => {
  for (const [src, dst] of [
    ["/grid", "https://worthhearing.co.uk/tools/grid-curtailment/"],
    ["/grid/?src=yt", "https://worthhearing.co.uk/tools/grid-curtailment/?src=yt"],
    ["/nhs", "https://worthhearing.co.uk/action/nhs-pension-2027/"],
    ["/council/", "https://worthhearing.co.uk/action/council-transparency/"],
    ["/crown", "https://worthhearing.co.uk/action/crown-hosting/"],
    ["/crown/?src=yt", "https://worthhearing.co.uk/action/crown-hosting/?src=yt"],
  ]) {
    const res = await worker.fetch(new Request(`https://worthhearing.co.uk${src}`), {}, {});
    assert.equal(res.status, 301, `${src} must return 301`);
    assert.equal(res.headers.get("Location"), dst, `${src} location mismatch`);
  }
});

test("POST /api/signal accepts personal_check_use and tool_interact", async () => {
  const calls = [];
  const mockDb = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              calls.push({ sql, args });
              return { success: true };
            },
          };
        },
      };
    },
  };
  for (const [ev, target, src] of [
    ["personal_check_use", "nhs-pension-2027", "community-reddit"],
    ["tool_interact", "grid-curtailment", "yt"],
  ]) {
    const res = await worker.fetch(
      new Request("https://worthhearing.co.uk/api/signal", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
        body: JSON.stringify({ event_type: ev, target_key: target, source: src }),
      }),
      { DB: mockDb },
      {}
    );
    assert.equal(res.status, 204, `${ev} should return 204`);
  }
  assert.equal(calls.length, 2);
  assert.equal(calls[0].args[1], "personal_check_use");
  assert.equal(calls[0].args[3], "community-reddit");
  assert.equal(calls[1].args[1], "tool_interact");
  assert.equal(calls[1].args[3], "yt");
});

test("every public HTML page has CF Web Analytics beacon and no personal PII", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const publicDir = path.join(testDir, "..", "public");
  const piiRe = /(jeremy\s+elrick|jeremymakesmusic|jeremyelrick881|elrickdigital)/i;
  let count = 0;

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith(".html")) {
        const rel = path.relative(publicDir, fullPath).replaceAll(path.sep, "/");
        const html = fs.readFileSync(fullPath, "utf8");
        assert.match(html, /efda712258ca4f14a9114090798bd68e/, `${rel} missing Cloudflare beacon`);
        assert.doesNotMatch(html, piiRe, `${rel} contains personal PII`);
        count++;
      }
    }
  }

  walk(publicDir);
  assert.ok(count >= 670, `Expected >= 670 public HTML pages, found ${count}`);
});

test("sitemap.xml indexes core tools, actions, councils, and all 650 MPs", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const xml = fs.readFileSync(path.join(testDir, "..", "public", "sitemap.xml"), "utf8");
  const locs = xml.match(/<loc>/g) || [];
  assert.ok(locs.length >= 670, `Expected >= 670 sitemap URLs, found ${locs.length}`);
  for (const needle of [
    "https://worthhearing.co.uk/action/",
    "https://worthhearing.co.uk/action/nhs-pension-2027/",
    "https://worthhearing.co.uk/action/crown-hosting/",
    "https://worthhearing.co.uk/action/council-transparency/",
    "https://worthhearing.co.uk/links/",
    "https://worthhearing.co.uk/mp/",
    "https://worthhearing.co.uk/spend/stockport/",
    "https://worthhearing.co.uk/tools/grid-curtailment/",
  ]) {
    assert.ok(xml.includes(needle), `sitemap.xml missing ${needle}`);
  }
});

test("action pages include personal_check and wh_src attribution", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  for (const slug of ["nhs-pension-2027", "crown-hosting"]) {
    const html = fs.readFileSync(
      path.join(testDir, "..", "public", "action", slug, "index.html"),
      "utf8"
    );
    assert.match(html, /personal_check_use/, `${slug} missing personal_check_use`);
    assert.match(html, /wh_src/, `${slug} missing wh_src attribution`);
    assert.match(html, /id="outcome-alert"/, `${slug} missing #outcome-alert`);
  }
});

test("/live redirects temporarily (302) to Worth Hearing Live", async () => {
  for (const src of ["/live", "/live/"]) {
    const res = await worker.fetch(new Request(`https://worthhearing.co.uk${src}`), {}, {});
    assert.equal(res.status, 302, `${src} must return 302`);
    assert.equal(res.headers.get("Location"), "https://www.youtube.com/watch?v=Yw3fS8j08SE");
  }
});

test("/api/chamber-status parses annunciator and fails open to ADJOURNED", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ slides: [{ lines: [{ displayOrder: 1, content: "Prime Minister's Questions" }] }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    const okRes = await worker.fetch(new Request("https://worthhearing.co.uk/api/chamber-status"), {}, {});
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.commons_status, "SITTING");
    assert.equal(okData.heading, "Prime Minister's Questions");
    assert.equal(okData.live_stream_url, "https://www.youtube.com/watch?v=Yw3fS8j08SE");

    globalThis.fetch = async () => {
      throw new Error("upstream down");
    };
    const errRes = await worker.fetch(new Request("https://worthhearing.co.uk/api/chamber-status"), {}, {});
    assert.equal(errRes.status, 200);
    const errData = await errRes.json();
    assert.equal(errData.commons_status, "ADJOURNED");
  } finally {
    globalThis.fetch = origFetch;
  }
});
