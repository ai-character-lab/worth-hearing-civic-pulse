export const YOUTUBE_CHANNEL_ID = "UCSd1K5cT7WvgztO2A0ZA63Q";
export const YOUTUBE_FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${YOUTUBE_CHANNEL_ID}`;
export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@worthhearing_official";

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

export function parseYouTubeFeed(xmlText, limit = 8) {
  const xml = String(xmlText || "");
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const videos = [];

  for (const entry of entries) {
    if (videos.length >= limit) break;
    const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    if (!idMatch) continue;
    const id = idMatch[1].trim();
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const linkMatch = entry.match(/<link[^>]+rel="alternate"[^>]+href="([^"]+)"/);
    const pubMatch = entry.match(/<published>([^<]+)<\/published>/);
    const thumbMatch = entry.match(/<media:thumbnail[^>]+url="([^"]+)"/);
    const viewsMatch = entry.match(/<media:statistics[^>]+views="(\d+)"/);
    const url = linkMatch ? decodeXmlEntities(linkMatch[1]) : `https://www.youtube.com/watch?v=${id}`;
    const isShort = /\/shorts\//i.test(url) || /#shorts\b/i.test(titleMatch ? titleMatch[1] : "");

    videos.push({
      id,
      title: decodeXmlEntities(titleMatch ? titleMatch[1].trim() : "Worth Hearing Video"),
      url,
      isShort,
      published: pubMatch ? pubMatch[1].trim() : "",
      thumb: thumbMatch ? decodeXmlEntities(thumbMatch[1]) : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      views: viewsMatch ? Number(viewsMatch[1]) : null,
    });
  }

  return videos;
}
