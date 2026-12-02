/**
 * Worth Hearing — UK Parliament Civic Pulse
 * Zero-dependency client & normaliser for official UK Parliament APIs (Open Parliament Licence v3.0).
 * Works identically on Cloudflare Workers and Node.js 20+ (Google Cloud Run).
 */

const USER_AGENT = "WorthHearingCivicPulse/1.0 (+https://youtube.com/@worthhearing_official)";

export const PARLIAMENT_ENDPOINTS = {
  bills: "https://bills-api.parliament.uk/api/v1/Bills?SortOrder=DateUpdatedDescending&Take=24",
  commonsDivisions: "https://commonsvotes-api.parliament.uk/data/divisions.json/search?queryParameters.take=20",
  lordsDivisions: "https://lordsvotes-api.parliament.uk/data/Divisions/search?Take=20",
  petitions: "https://petition.parliament.uk/petitions.json?state=open&page=1",
};

const TOPIC_RULES = [
  { tag: "Economy & Tax", re: /\b(finance|tax\w*|budget\w*|vat|business rates|pension\w*|wage\w*|inflation|dut(?:y|ies)|treasury|fiscal|bank\w*|cost of living|welfare|benefit\w*)\b/i },
  { tag: "Justice & Courts", re: /\b(courts?|tribunals?|crimes?|criminal\w*|sentenc\w*|prisons?|police|policing|justice|legal|law\w*|fraud|hillsborough|accountability|inquir(?:y|ies))\b/i },
  { tag: "Health & NHS", re: /\b(nhs|health\w*|hospitals?|doctors?|nurses?|mental health|care|pharm\w*|fluorid\w*|flour|food|cancer|gp|dentist\w*|vaccin\w*)\b/i },
  { tag: "Energy & Climate", re: /\b(energy|electric\w*|gas|climate|net zero|carbon|wind|solar|nuclear|water|sewage|environment\w*|fuel|oil|grid)\b/i },
  { tag: "Housing & Planning", re: /\b(housing|rent\w*|leasehold\w*|planning|tenants?|landlords?|mortgages?|homeless\w*|infrastructure|roads?|rail\w*|transport\w*|a34)\b/i },
  { tag: "Borders & Migration", re: /\b(migration|immigra\w*|asylum|borders?|visas?|ilr|citizenship|refugees?|deport\w*|channel)\b/i },
  { tag: "Media & Tech", re: /\b(bbc|licence fee|stream\w*|ai|artificial intelligence|online|data|cyber\w*|digital|social media|copyright|broadcast\w*|telecom\w*)\b/i },
  { tag: "Constitution & Rights", re: /\b(elect\w*|vot(?:e|es|ing|er|ers)|parliament\w*|lords|referendum\w*|devolution|scotland|wales|northern ireland|human rights|free speech|protest\w*|charter)\b/i },
  { tag: "Defence & Foreign", re: /\b(defence|military|armed forces|nato|ukraine|foreign|trade|sanction\w*|treat(?:y|ies)|veterans?|security)\b/i },
];

export function classifyTopics(text) {
  const input = String(text || "");
  const matches = [];
  for (const rule of TOPIC_RULES) {
    if (rule.re.test(input)) matches.push(rule.tag);
  }
  return matches.length > 0 ? matches.slice(0, 2) : ["General"];
}

export function stripHtml(html) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&lsquo;|&rsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&hellip;/gi, "…")
    .replace(/\s+/g, " ")
    .trim();
}

export function stageProgress(stageDesc = "", abbr = "", isAct = false) {
  if (isAct) return { index: 5, label: "Royal Assent" };
  const s = `${abbr} ${stageDesc}`.toLowerCase();
  if (/\b(royal assent|act)\b/.test(s)) return { index: 5, label: "Royal Assent" };
  if (/\b(consideration of|ping|amendments)\b/.test(s)) return { index: 4, label: "Amendments" };
  if (/\b(3r|3rd reading|third reading)\b/.test(s)) return { index: 4, label: "3rd Reading" };
  if (/\b(rep|report)\b/.test(s)) return { index: 3, label: "Report" };
  if (/\b(cs|committee)\b/.test(s)) return { index: 2, label: "Committee" };
  if (/\b(2r|2nd reading|second reading)\b/.test(s)) return { index: 1, label: "2nd Reading" };
  return { index: 0, label: stageDesc || "1st Reading" };
}

export function normaliseBills(raw, nowMs = Date.now()) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return items.map((b) => {
    const stage = b.currentStage || {};
    const sittings = Array.isArray(stage.stageSittings) ? stage.stageSittings : [];
    const nextSitting = sittings
      .map((s) => s.date)
      .filter(Boolean)
      .sort()[0] || null;

    const nextSittingMs = nextSitting ? Date.parse(nextSitting) : NaN;
    const daysToSitting = Number.isFinite(nextSittingMs)
      ? Math.round((nextSittingMs - nowMs) / 86400000)
      : null;

    const progress = stageProgress(stage.description, stage.abbreviation, Boolean(b.isAct));
    const topics = classifyTopics(b.shortTitle);

    let score = 45 + progress.index * 8;
    if (daysToSitting !== null && daysToSitting >= -1 && daysToSitting <= 7) score += 20;
    if (b.currentHouse === "Lords" && progress.index >= 2) score += 5;
    if (b.isDefeated || b.billWithdrawn) score = Math.max(15, score - 30);
    score = Math.min(99, Math.max(10, score));

    return {
      id: b.billId,
      kind: "bill",
      title: b.shortTitle || `Bill #${b.billId}`,
      house: b.currentHouse || b.originatingHouse || "Parliament",
      originatingHouse: b.originatingHouse || null,
      stage: stage.description || "Introduced",
      stageAbbr: stage.abbreviation || "",
      stageIndex: progress.index,
      isAct: Boolean(b.isAct),
      isDefeated: Boolean(b.isDefeated),
      withdrawn: Boolean(b.billWithdrawn),
      lastUpdate: b.lastUpdate || null,
      nextSitting,
      daysToSitting,
      topics,
      score,
      url: `https://bills.parliament.uk/bills/${b.billId}`,
      apiPublicationsUrl: `/api/bill/${b.billId}/publications`,
    };
  });
}

export function normaliseCommonsDivisions(raw) {
  const items = Array.isArray(raw) ? raw : [];
  return items.map((d) => {
    const aye = Number(d.AyeCount || 0);
    const no = Number(d.NoCount || 0);
    const total = aye + no;
    const margin = Math.abs(aye - no);
    const marginPct = total > 0 ? Math.round((margin / total) * 1000) / 10 : 0;
    const passed = aye > no;
    const topics = classifyTopics(d.Title);

    const tellers = (arr) =>
      (Array.isArray(arr) ? arr : []).slice(0, 2).map((t) => ({
        name: t.Name,
        party: t.Party,
        abbr: t.PartyAbbreviation || "",
        colour: t.PartyColour ? `#${t.PartyColour.replace(/^#/, "")}` : "#8E97A8",
      }));

    let score = 50;
    if (total >= 300) score += 15;
    if (margin <= 20) score += 28;
    else if (margin <= 60) score += 18;
    else if (margin <= 120) score += 8;
    if (passed) score += 6;
    score = Math.min(99, Math.max(15, score));

    return {
      id: d.DivisionId,
      kind: "commons_division",
      house: "Commons",
      number: d.Number,
      title: d.Title || `Commons Division #${d.Number}`,
      date: d.Date || null,
      aye,
      no,
      total,
      margin,
      marginPct,
      passed,
      isClose: margin <= 35 && total >= 100,
      ayeTellers: tellers(d.AyeTellers),
      noTellers: tellers(d.NoTellers),
      topics,
      score,
      url: `https://votes.parliament.uk/votes/commons/division/${d.DivisionId}`,
    };
  });
}

export function normaliseLordsDivisions(raw) {
  const items = Array.isArray(raw) ? raw : [];
  return items.map((d) => {
    const content = Number(d.authoritativeContentCount ?? d.memberContentCount ?? 0);
    const notContent = Number(d.authoritativeNotContentCount ?? d.memberNotContentCount ?? 0);
    const total = content + notContent;
    const margin = Math.abs(content - notContent);
    const marginPct = total > 0 ? Math.round((margin / total) * 1000) / 10 : 0;
    const govWin = d.isGovernmentWin !== false;
    const motionNote = stripHtml(d.amendmentMotionNotes || d.notes || "");
    const topics = classifyTopics(`${d.title || ""} ${motionNote}`);

    const tellers = (arr) =>
      (Array.isArray(arr) ? arr : []).slice(0, 2).map((t) => ({
        name: t.name,
        party: t.party,
        abbr: t.partyAbbreviation || "",
        colour: t.partyColour ? `#${t.partyColour.replace(/^#/, "")}` : "#8E97A8",
      }));

    let score = 48;
    if (!govWin) score += 32; // Government defeat in the Lords is high editorial signal
    if (margin <= 15 && total >= 80) score += 18;
    else if (margin <= 40 && total >= 80) score += 10;
    if (total >= 250) score += 10;
    score = Math.min(99, Math.max(15, score));

    return {
      id: d.divisionId,
      kind: "lords_division",
      house: "Lords",
      number: d.number,
      title: d.title || `Lords Division #${d.number}`,
      summary: motionNote,
      date: d.remoteVotingStart || d.date || null,
      aye: content,
      no: notContent,
      total,
      margin,
      marginPct,
      govWin,
      govDefeat: !govWin,
      isClose: margin <= 25 && total >= 80,
      ayeTellers: tellers(d.contentTellers),
      noTellers: tellers(d.notContentTellers),
      topics,
      score,
      url: `https://votes.parliament.uk/votes/lords/division/${d.divisionId}`,
    };
  });
}

export function normalisePetitions(raw, nowMs = Date.now()) {
  const items = Array.isArray(raw?.data) ? raw.data : [];
  return items.slice(0, 20).map((p) => {
    const a = p.attributes || {};
    const sigs = Number(a.signature_count || 0);
    const closingDate = a.closing_date || null;
    const daysLeft = closingDate
      ? Math.max(0, Math.ceil((Date.parse(closingDate) - nowMs) / 86400000))
      : null;

    const topics = classifyTopics(`${a.action || ""} ${a.background || ""}`);
    let score = 40;
    if (sigs >= 500000) score = 98;
    else if (sigs >= 100000) score = 88;
    else if (sigs >= 50000) score = 76;
    else if (sigs >= 10000) score = 64;
    if (daysLeft !== null && daysLeft <= 14 && sigs >= 10000) score = Math.min(99, score + 6);

    return {
      id: p.id,
      kind: "petition",
      title: a.action || `Petition #${p.id}`,
      background: a.background || "",
      signatures: sigs,
      pctOf10k: Math.min(100, Math.round((sigs / 10000) * 100)),
      pctOf100k: Math.min(100, Math.round((sigs / 100000) * 100)),
      hasResponseThreshold: sigs >= 10000,
      hasDebateThreshold: sigs >= 100000,
      hasGovResponse: Boolean(a.government_response_at),
      debateScheduled: Boolean(a.scheduled_debate_date || a.debate_outcome_at),
      closingDate,
      daysLeft,
      updatedAt: a.updated_at || null,
      topics,
      score,
      url: `https://petition.parliament.uk/petitions/${p.id}`,
    };
  });
}

async function fetchJson(url, fetchImpl = fetch, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function buildCivicPulse(fetchImpl = fetch, nowMs = Date.now()) {
  const [billsRes, commonsRes, lordsRes, petitionsRes] = await Promise.allSettled([
    fetchJson(PARLIAMENT_ENDPOINTS.bills, fetchImpl),
    fetchJson(PARLIAMENT_ENDPOINTS.commonsDivisions, fetchImpl),
    fetchJson(PARLIAMENT_ENDPOINTS.lordsDivisions, fetchImpl),
    fetchJson(PARLIAMENT_ENDPOINTS.petitions, fetchImpl),
  ]);

  const errors = [];
  const bills = billsRes.status === "fulfilled"
    ? normaliseBills(billsRes.value, nowMs)
    : (errors.push(`Bills API: ${billsRes.reason?.message || "unavailable"}`), []);

  const commonsDivisions = commonsRes.status === "fulfilled"
    ? normaliseCommonsDivisions(commonsRes.value)
    : (errors.push(`Commons Votes API: ${commonsRes.reason?.message || "unavailable"}`), []);

  const lordsDivisions = lordsRes.status === "fulfilled"
    ? normaliseLordsDivisions(lordsRes.value)
    : (errors.push(`Lords Votes API: ${lordsRes.reason?.message || "unavailable"}`), []);

  const petitions = petitionsRes.status === "fulfilled"
    ? normalisePetitions(petitionsRes.value, nowMs)
    : (errors.push(`Petitions API: ${petitionsRes.reason?.message || "unavailable"}`), []);

  const closestCommons = commonsDivisions
    .filter((d) => d.total >= 50)
    .sort((a, b) => a.margin - b.margin)[0] || commonsDivisions[0] || null;

  const lordsDefeats = lordsDivisions.filter((d) => d.govDefeat).length;
  const upcomingBills7d = bills.filter(
    (b) => b.daysToSitting !== null && b.daysToSitting >= 0 && b.daysToSitting <= 7
  ).length;
  const petitionsOver100k = petitions.filter((p) => p.hasDebateThreshold).length;

  const radar = [
    ...commonsDivisions.slice(0, 8),
    ...lordsDivisions.slice(0, 8),
    ...bills.slice(0, 10),
    ...petitions.slice(0, 8),
  ]
    .sort((a, b) => b.score - a.score)
    .slice(0, 18);

  const topicSet = new Set();
  for (const list of [bills, commonsDivisions, lordsDivisions, petitions]) {
    for (const item of list) {
      for (const t of item.topics || []) topicSet.add(t);
    }
  }

  return {
    generatedAt: new Date(nowMs).toISOString(),
    licence: "Contains Parliamentary information licensed under the Open Parliament Licence v3.0.",
    errors,
    kpis: {
      topPetition: petitions[0]
        ? {
            id: petitions[0].id,
            title: petitions[0].title,
            signatures: petitions[0].signatures,
            over100kCount: petitionsOver100k,
          }
        : null,
      closestCommons: closestCommons
        ? {
            id: closestCommons.id,
            title: closestCommons.title,
            margin: closestCommons.margin,
            aye: closestCommons.aye,
            no: closestCommons.no,
          }
        : null,
      lordsDefeats,
      lordsChecked: lordsDivisions.length,
      upcomingBills7d,
      billsTracked: bills.length,
    },
    topics: ["All Topics", ...Array.from(topicSet).sort()],
    radar,
    commonsDivisions,
    lordsDivisions,
    bills,
    petitions,
  };
}

export async function fetchBillPublications(billId, fetchImpl = fetch) {
  const cleanId = String(billId || "").replace(/[^0-9]/g, "");
  if (!cleanId) throw new Error("Invalid bill ID");
  const url = `https://bills-api.parliament.uk/api/v1/Bills/${cleanId}/Publications`;
  const data = await fetchJson(url, fetchImpl);
  const pubs = Array.isArray(data?.publications) ? data.publications : [];
  return {
    billId: Number(cleanId),
    publications: pubs.slice(0, 12).map((pub) => ({
      id: pub.id,
      title: pub.title,
      type: pub.publicationType?.name || "Publication",
      date: pub.displayDate || null,
      files: (Array.isArray(pub.files) ? pub.files : []).map((f) => ({
        id: f.id,
        filename: f.filename,
        contentType: f.contentType,
        sizeBytes: f.contentLength,
        downloadUrl: `https://bills-api.parliament.uk/api/v1/Publications/${pub.id}/Documents/${f.id}/Download`,
      })),
    })),
  };
}
