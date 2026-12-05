const MAX_RESPONSE_BYTES = 512_000;
const MAX_QUERY_CHARS = 300;

function publicUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port
      || !/^[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z][a-z\d-]*$/i.test(host)
      || /\.(?:local|localhost|internal|home|lan|test|invalid|onion)$/i.test(host)) return null;
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchText(url, headers, redirect = "error") {
  const response = await fetch(url, {
    headers: { "User-Agent": BROWSER_UA, "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", ...headers },
    redirect,
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok || !response.body) throw new Error("Web provider did not respond");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) throw new Error("Web provider returned too much data");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function decodeHtml(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (entity, key) => {
    const named = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
    if (!key.startsWith("#")) return named[key.toLowerCase()];
    const code = key[1].toLowerCase() === "x" ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function plainText(value) {
  return decodeHtml(value.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function stripCdata(value) {
  return String(value || "").replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1");
}

async function searchDuckDuckGo(query) {
  const endpoint = new URL("https://html.duckduckgo.com/html/");
  endpoint.searchParams.set("q", query.slice(0, MAX_QUERY_CHARS));
  const html = await fetchText(endpoint, { Accept: "text/html" });
  const items = new Map();
  for (const match of html.matchAll(/<a\b([^>]+)>([\s\S]*?)<\/a>/gi)) {
    const [, attributes, content] = match;
    const kind = attributes.match(/\bclass="[^"]*\b(result__a|result__snippet)\b[^"]*"/i)?.[1];
    const href = attributes.match(/\bhref="([^"]+)"/i)?.[1];
    if (!kind || !href) continue;
    const outbound = new URL(decodeHtml(href), endpoint);
    const value = outbound.hostname === "duckduckgo.com" && outbound.pathname === "/l/"
      ? outbound.searchParams.get("uddg") : outbound.href;
    const target = publicUrl(value);
    if (!target) continue;
    const url = target.href;
    if (kind === "result__a" && !items.has(url)) {
      if (items.size === 5) break;
      items.set(url, { url, title: plainText(content).slice(0, 180), excerpt: "" });
    } else if (kind === "result__snippet" && items.has(url)) {
      items.get(url).excerpt = plainText(content).slice(0, 500);
    }
  }
  return [...items.values()];
}

async function searchBingRss(query) {
  const endpoint = new URL("https://www.bing.com/search");
  endpoint.searchParams.set("format", "rss");
  endpoint.searchParams.set("q", query.slice(0, MAX_QUERY_CHARS));
  const xml = await fetchText(endpoint, { Accept: "application/rss+xml, application/xml, text/xml" }, "follow");
  const sources = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const block = match[1];
    const rawLink = stripCdata(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "").trim();
    const target = publicUrl(decodeHtml(rawLink));
    if (!target) continue;
    const title = plainText(stripCdata(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "")).slice(0, 180);
    const excerpt = plainText(stripCdata(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "")).slice(0, 500);
    if (!title) continue;
    sources.push({ url: target.href, title, excerpt });
    if (sources.length === 5) break;
  }
  return sources;
}

async function search(query) {
  try {
    const ddg = await searchDuckDuckGo(query);
    if (ddg.length) return { mode: "search", sources: ddg };
  } catch {
    /* fallback to Bing RSS when DuckDuckGo blocks datacenter IPs */
  }
  const bing = await searchBingRss(query);
  if (bing.length) return { mode: "search", sources: bing };
  throw new Error("No public web results");
}

async function read(target) {
  try {
    const data = JSON.parse(await fetchText("https://r.jina.ai/" + target.href, {
      Accept: "application/json",
      "X-Respond-With": "markdown",
    })).data;
    const excerpt = typeof data?.content === "string" ? data.content.trim().slice(0, 6500) : "";
    if (excerpt) {
      const title = typeof data?.title === "string" ? data.title.trim().slice(0, 180) : "";
      const canonical = publicUrl(data?.url) || target;
      return { mode: "read", sources: [{ url: canonical.href, title: title || canonical.hostname, excerpt }] };
    }
  } catch {
    /* fallback to direct public HTML extraction */
  }
  const html = await fetchText(target.href, { Accept: "text/html, text/plain" }, "follow");
  const title = plainText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").slice(0, 180) || target.hostname;
  const cleaned = html
    .replace(/<(script|style|noscript|svg|head)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const excerpt = decodeHtml(cleaned).replace(/\s+/g, " ").trim().slice(0, 6500);
  if (!excerpt) throw new Error("No readable page text");
  return { mode: "read", sources: [{ url: target.href, title, excerpt }] };
}

export function webEvidence(question) {
  const link = question.match(/https?:\/\/[^\s<>"'“”「」]+/i)?.[0];
  if (!link) return search(question);
  const target = publicUrl(link.replace(/[),.;，。；！）]+$/u, ""));
  if (!target) throw new Error("Only public HTTP pages can be read");
  return read(target);
}
