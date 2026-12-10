/**
 * CineVanta MovieLinkBD 24/7 Telegram Bot (Cloudflare Worker)
 * - Text-only fast response (No Poster Image): Title + Quality + Download Link Buttons
 * - Automatic multi-mirror fallback so EU/US/Asia Cloudflare edges all work
 * - Environment Variable required: BOT_TOKEN
 */

const BROWSER_UA =
  "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

const MIRRORS = [
  "https://movielinkbd.tv",
  "https://movielinkbd.one",
  "https://movielinkbd.work",
  "https://movielinkbd.shop",
  "https://ubebrd.movielinkbd.de",
  "https://rxvpwh.movielinkbd.de",
  "https://movielinkbd.de"
];

let cachedMirrorBase = null;
let cachedMirrorTime = 0;

function unescapeHtml(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&#8217;/g, "’");
}

function escapeTgHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function cleanText(html = "") {
  return unescapeHtml(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function decodeDataDl(b, sHex, rounds) {
  try {
    let x = parseInt(sHex, 16) >>> 0;
    for (let i = 0; i < rounds; i++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    }
    const raw = atob(b);
    let out = "";
    for (let j = 0; j < raw.length; j++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
      out += String.fromCharCode(raw.charCodeAt(j) ^ ((x >>> 16) & 255));
    }
    return out;
  } catch {
    return "";
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

function normalizeUrl(rawUrl, base) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) return `${base.replace(/\/$/, "")}${trimmed}`;
  if (trimmed.startsWith("http://")) return trimmed.replace(/^http:\/\//i, "https://");
  if (trimmed.startsWith("https://")) return trimmed;
  return `${base.replace(/\/$/, "")}/${trimmed}`;
}

function parseMovieCards(html, base) {
  const list = [];
  const marker = '<div class="movie-card"';
  let pos = html.indexOf(marker);
  while (pos !== -1) {
    const nextPos = html.indexOf(marker, pos + marker.length);
    const endPos = nextPos !== -1 ? Math.min(nextPos, pos + 3500) : Math.min(html.length, pos + 3500);
    const card = html.slice(pos, endPos);

    const linkMatch = card.match(/href=["'](\/(?:movie|series|drama)\/[^"']+|https?:\/\/[^"']+)["']/);
    const rawLink = linkMatch ? linkMatch[1] : "";
    const fullLink = normalizeUrl(rawLink, base);

    const titleMatch =
      card.match(/<a[^>]+class=["']title["'][^>]*>([\s\S]*?)<\/a>/) ||
      card.match(/alt=["']([^"']+)["']/);
    const title = titleMatch ? cleanText(titleMatch[1]) : "";

    const qualityMatch = card.match(/<span class=["']quality["'][^>]*>([\s\S]*?)<\/span>/);
    const quality = qualityMatch ? cleanText(qualityMatch[1]) : "";

    const langMatch = card.match(/<span class=["']language["'][^>]*>([\s\S]*?)<\/span>/);
    const language = langMatch ? cleanText(langMatch[1]) : "";

    if (title && fullLink) {
      list.push({
        title,
        link: fullLink,
        path: rawLink.startsWith("/") ? rawLink : new URL(fullLink).pathname,
        quality,
        language
      });
    }
    pos = nextPos;
  }
  return list;
}

async function searchMovies(query) {
  const orderedMirrors = cachedMirrorBase
    ? [cachedMirrorBase, ...MIRRORS.filter((m) => m !== cachedMirrorBase)]
    : MIRRORS;

  const qLower = query.trim().toLowerCase();
  const trace = [];

  for (const base of orderedMirrors) {
    try {
      const url = `${base}/search?q=${encodeURIComponent(query.trim())}`;
      const res = await fetchWithTimeout(
        url,
        {
          headers: {
            "User-Agent": BROWSER_UA,
            Accept: "text/html,application/xhtml+xml,*/*",
            "Accept-Language": "en-US,en;q=0.9",
            Referer: `${base}/`
          },
          redirect: "follow"
        },
        4500
      );
      trace.push(`${new URL(base).host}:${res.status}`);
      if (!res.ok) continue;
      const html = await res.text();
      const finalOrigin = new URL(res.url);
      const activeBase = `https://${finalOrigin.host}`;
      const results = parseMovieCards(html, activeBase);

      if (results.length > 0) {
        cachedMirrorBase = activeBase;
        cachedMirrorTime = Date.now();
        // Rank exact / closer title matches first
        results.sort((a, b) => {
          const aHas = a.title.toLowerCase().includes(qLower) ? 1 : 0;
          const bHas = b.title.toLowerCase().includes(qLower) ? 1 : 0;
          return bHas - aHas;
        });
        return { base: activeBase, results, trace };
      }
    } catch (e) {
      trace.push(`${new URL(base).host}:err`);
    }
  }
  return { base: cachedMirrorBase || MIRRORS[0], results: [], trace };
}

async function getMovieDetails(moviePathOrUrl) {
  const base = cachedMirrorBase || MIRRORS[0];
  const targetUrl = normalizeUrl(moviePathOrUrl, base);
  try {
    const res = await fetchWithTimeout(
      targetUrl,
      {
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "text/html,application/xhtml+xml,*/*",
          "Accept-Language": "en-US,en;q=0.9",
          Referer: `${base}/`
        },
        redirect: "follow"
      },
      6500
    );
    if (!res.ok) return null;
    const html = await res.text();

    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const title = h1 ? cleanText(h1[1]) : ogTitle ? unescapeHtml(ogTitle[1]).split(" Download")[0].trim() : "Movie";

    const langMatch = html.match(/Language:\s*<\/b>\s*([^<]+)/i);
    const qualMatch = html.match(/Quality:\s*<\/b>\s*([^<]+)/i);
    const resMatch = html.match(/Resolution:\s*<\/b>\s*([^<]+)/i);

    const language = langMatch ? cleanText(langMatch[1]) : "";
    const quality = qualMatch ? cleanText(qualMatch[1]) : "";
    const resolution = resMatch ? cleanText(resMatch[1]) : "";

    const downloads = [];
    const tagRegex = /<a\b([^>]*\bdata-dl=[^>]*)>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = tagRegex.exec(html)) !== null) {
      const attrs = m[1];
      const label = cleanText(m[2]);
      const dl = attrs.match(/data-dl=["']([^"']+)["']/)?.[1];
      const ds = attrs.match(/data-ds=["']([^"']+)["']/)?.[1] || "";
      const dr = parseInt(attrs.match(/data-dr=["'](\d+)["']/)?.[1] || "0", 10);
      if (!dl) continue;
      const decoded = decodeDataDl(dl, ds, dr);
      if (!decoded || (!decoded.startsWith("/") && !decoded.startsWith("http"))) continue;
      const cleanUrl = normalizeUrl(decoded, base);
      if (!/^https:\/\/[a-zA-Z0-9.-]+\/[^\s"'<>]+$/.test(cleanUrl)) continue;
      const q = label.match(/\b(2160p|4K|1080p|720p|480p|360p|HEVC)\b/i)?.[1] || "HD";
      const size = label.match(/\b(\d+(?:\.\d+)?\s*(?:GB|MB))\b/i)?.[1] || "";
      downloads.push({
        label: size ? `${q} (${size})` : q,
        url: cleanUrl
      });
      if (downloads.length >= 6) break;
    }

    return {
      title,
      language,
      quality,
      resolution,
      pageUrl: targetUrl,
      downloads
    };
  } catch {
    return null;
  }
}

async function tgCall(token, method, payload) {
  const res = await fetchWithTimeout(
    `https://api.telegram.org/bot${token}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    },
    8000
  );
  return res.json();
}

function buildTextMessage(details) {
  let msg = `🎬 <b>${escapeTgHtml(details.title)}</b>\n`;
  if (details.quality || details.resolution) {
    const qText = [details.quality, details.resolution].filter(Boolean).join(" • ");
    msg += `📺 <b>Quality:</b> ${escapeTgHtml(qText)}\n`;
  }
  if (details.language) {
    msg += `🗣️ <b>Language:</b> ${escapeTgHtml(details.language)}\n`;
  }
  msg += `\n👇 <b>Download Links:</b>`;
  return msg;
}

function buildKeyboard(details, otherResults = []) {
  const rows = [];

  for (let i = 0; i < details.downloads.length; i += 2) {
    const row = details.downloads.slice(i, i + 2).map((d) => ({
      text: `📥 ${d.label}`,
      url: d.url
    }));
    rows.push(row);
  }

  if (/^https:\/\/[a-zA-Z0-9.-]+\/[^\s"'<>]+$/.test(details.pageUrl || "")) {
    rows.push([{ text: "🌐 All Download Links", url: details.pageUrl }]);
  }

  if (otherResults.length > 0) {
    for (const item of otherResults.slice(0, 3)) {
      const slug = (item.path || "").replace(/[^\x20-\x7E]/g, "").slice(0, 50);
      if (slug) {
        rows.push([{ text: `🔎 ${item.title.slice(0, 42)}`, callback_data: `mv:${slug}` }]);
      }
    }
  }

  return { inline_keyboard: rows };
}

async function sendMovieResponse(token, chatId, replyToMessageId, details, otherResults = []) {
  const text = buildTextMessage(details);
  const reply_markup = buildKeyboard(details, otherResults);

  const res = await tgCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_to_message_id: replyToMessageId,
    reply_markup
  });
  if (res.ok) return res;

  // Retry without reply_to_message_id
  const res2 = await tgCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup
  });
  if (res2.ok) return res2;

  // Plain fallback if button URLs rejected
  const linksText = details.downloads.map((d) => `📥 ${d.label}: ${d.url}`).join("\n");
  return tgCall(token, "sendMessage", {
    chat_id: chatId,
    disable_web_page_preview: true,
    text: `🎬 ${details.title}\n\n${linksText}\n\n🌐 ${details.pageUrl}`
  });
}

async function handleUpdate(token, update) {
  try {
    if (update.callback_query) {
      const cq = update.callback_query;
      const data = cq.data || "";
      if (data.startsWith("mv:")) {
        const moviePath = data.slice(3);
        await tgCall(token, "answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Fetching download links..."
        });
        const details = await getMovieDetails(moviePath);
        if (details) {
          await sendMovieResponse(token, cq.message.chat.id, cq.message.message_id, details);
        }
      }
      return;
    }

    const msg = update.message || update.channel_post;
    if (!msg || !msg.text) return;

    const chatId = msg.chat.id;
    const chatType = msg.chat.type;
    const rawText = msg.text.trim();

    if (rawText === "/start" || rawText.startsWith("/start@")) {
      await tgCall(token, "sendMessage", {
        chat_id: chatId,
        reply_to_message_id: msg.message_id,
        parse_mode: "HTML",
        text:
          "🍿 <b>Welcome to MovieLinkBD 24/7 Bot!</b>\n\n" +
          "Kisi bhi Movie ya Web Series ka naam bhejein (jaise <code>Pushpa 2</code> ya <code>Bahubali</code>) — main turant uski <b>Quality & Download Links</b> bhejunga!"
      });
      return;
    }

    let query = rawText;
    if (rawText.startsWith("/search ") || rawText.startsWith("/movie ")) {
      query = rawText.replace(/^\/(?:search|movie)\s+/i, "").trim();
    } else if (rawText.startsWith("/")) {
      return;
    }

    const fillerWords = new Set(["hi", "hello", "hey", "ok", "okay", "thanks", "thank you", "bye", "nice", "good", "lol", "bro"]);
    if (query.length < 2 || query.length > 60 || (chatType !== "private" && fillerWords.has(query.toLowerCase()))) {
      return;
    }

    await tgCall(token, "sendChatAction", { chat_id: chatId, action: "typing" });

    const { results, trace } = await searchMovies(query);
    if (!results || results.length === 0) {
      await tgCall(token, "sendMessage", {
        chat_id: chatId,
        reply_to_message_id: msg.message_id,
        text: `❌ "${query}" ke liye koi movie/series nahi mili.\n(${(trace || []).join(", ")})`
      });
      return;
    }

    const topMatch = results[0];
    const details = await getMovieDetails(topMatch.link);
    if (!details) {
      await tgCall(token, "sendMessage", {
        chat_id: chatId,
        reply_to_message_id: msg.message_id,
        text: `⚠️ "${topMatch.title}" load karne me error aaya, dubara try karein.`
      });
      return;
    }

    await sendMovieResponse(token, chatId, msg.message_id, details, results.slice(1, 4));
  } catch (e) {
    console.error("handleUpdate error:", e);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const token = env.BOT_TOKEN;

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(
        "✅ MovieLinkBD 24/7 Telegram Bot is Running! (Text + Quality + Download Links Only)",
        { headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }

    if (request.method === "GET" && url.pathname === "/test") {
      const q = url.searchParams.get("q") || "Bahubali";
      const { base, results } = await searchMovies(q);
      const details = results[0] ? await getMovieDetails(results[0].link) : null;
      return new Response(JSON.stringify({ base, count: results.length, first: details }, null, 2), {
        headers: { "Content-Type": "application/json" }
      });
    }

    if (request.method === "GET" && url.pathname === "/setup") {
      if (!token) {
        return new Response("❌ BOT_TOKEN secret is not set!", { status: 500 });
      }
      const webhookUrl = `${url.origin}/webhook`;
      const res = await tgCall(token, "setWebhook", { url: webhookUrl, drop_pending_updates: true });
      return new Response(JSON.stringify({ webhookUrl, telegramResponse: res }, null, 2), {
        headers: { "Content-Type": "application/json" }
      });
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      if (!token) return new Response("Missing BOT_TOKEN", { status: 500 });

      let update;
      try {
        update = await request.json();
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      await handleUpdate(token, update);
      return new Response("OK", { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  }
};
