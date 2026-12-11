/**
 * Shared MovieLinkBD Scraper & Telegram Sender (Text + Quality + Download Links)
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
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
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

export function decodeDataDl(b, sHex, rounds) {
  try {
    let x = parseInt(sHex, 16) >>> 0;
    for (let i = 0; i < rounds; i++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    }
    const raw = Buffer.from(b, "base64").toString("latin1");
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

    const posterMatch =
      card.match(/data-src=["'](https?:\/\/[^"']+)["']/i) ||
      card.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i) ||
      card.match(/--pz:url\(([^)]+)\)/);
    const poster = posterMatch ? posterMatch[1].trim() : "";

    if (title && fullLink) {
      list.push({
        title,
        link: fullLink,
        path: rawLink.startsWith("/") ? rawLink : new URL(fullLink).pathname,
        quality,
        language,
        poster
      });
    }
    pos = nextPos;
  }
  return list;
}

export async function searchMovies(query) {
  const now = Date.now();
  const validCache = cachedMirrorBase && now - cachedMirrorTime < 20 * 60 * 1000;
  const orderedMirrors = validCache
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
        5000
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
        const score = (item) => {
          const t = item.title.toLowerCase();
          const l = (item.language || "").toLowerCase();
          let s = 0;
          if (t === qLower || t.startsWith(`${qLower} (`)) s += 100;
          else if (t.includes(qLower)) s += 50;
          if (l.includes("hindi") || l.includes("dual") || t.includes("hindi")) s += 20;
          return s;
        };
        results.sort((a, b) => score(b) - score(a));
        return { base: activeBase, results, trace };
      }
    } catch {
      trace.push(`${new URL(base).host}:err`);
    }
  }
  return { base: cachedMirrorBase || MIRRORS[0], results: [], trace };
}

async function resolveDirectFileUrl(fileUrl, base, referer) {
  try {
    const res = await fetchWithTimeout(
      fileUrl,
      {
        headers: { "User-Agent": BROWSER_UA, Referer: referer },
        redirect: "follow"
      },
      4500
    );
    if (!res.ok) return fileUrl;
    const html = await res.text();

    const directInline = html.match(/https?:\/\/(?:cdn\.fnckcdn\.com|[^"'\s<>]*newcdn[^"'\s<>]*|fsl[^"'\s<>]*)\/[^"'\s<>]+/);
    if (directInline) return directInline[0];

    const mirrorMatch =
      html.match(/<a[^>]+href=["'](\/file\/[^"']+)["'][^>]*data-host=["'](?:fsl|oneclick|mp4-entry)["']/i) ||
      html.match(/<a[^>]+data-host=["'](?:fsl|oneclick|mp4-entry)["'][^>]*href=["'](\/file\/[^"']+)["']/i) ||
      html.match(/<a[^>]+href=["'](\/file\/[^"']+)["'][^>]*class=["'][^"']*dlh-arow["']/i);

    if (mirrorMatch) {
      const subUrl = normalizeUrl(mirrorMatch[1], base);
      const subRes = await fetchWithTimeout(
        subUrl,
        {
          headers: { "User-Agent": BROWSER_UA, Referer: fileUrl },
          redirect: "follow"
        },
        4500
      );
      if (subRes.ok) {
        const subHtml = await subRes.text();
        const finalMatch =
          subHtml.match(/href=["'](https?:\/\/(?:cdn\.fnckcdn\.com|[^"']*newcdn[^"']*|[^"']*workers\.dev|[^"']*movielink[^"']*\.app|[^"']*dramalink[^"']*|[^"']*r2\.dev)\/[^"']+)["']/i) ||
          subHtml.match(/href=["'](https?:\/\/[^"']+\.(?:mp4|mkv)(?:\?[^"']*)?)["']/i) ||
          subHtml.match(/<a[^>]+href=["'](https?:\/\/(?!(?:[^"']*movielinkbd\.|[^"']*t\.me|[^"']*telegram|[^"']*google|[^"']*jsdelivr|[^"']*cloudflare|[^"']*fontawesome))[^"']+)["'][^>]*class=["'][^"']*btn/i);
        if (finalMatch) return finalMatch[1];
      }
    }
    return fileUrl;
  } catch {
    return fileUrl;
  }
}

export async function getMovieDetails(moviePathOrUrl) {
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

    const posterMatch =
      html.match(/--pz:url\(([^)]+)\)/) ||
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const poster = posterMatch ? posterMatch[1].trim() : "";

    const langMatch = html.match(/Language:\s*<\/b>\s*([^<]+)/i);
    const qualMatch = html.match(/Quality:\s*<\/b>\s*([^<]+)/i);
    const resMatch = html.match(/Resolution:\s*<\/b>\s*([^<]+)/i);

    const language = langMatch ? cleanText(langMatch[1]) : "";
    const quality = qualMatch ? cleanText(qualMatch[1]) : "";
    const resolution = resMatch ? cleanText(resMatch[1]) : "";

    const allDl = [];
    const tagRegex = /<a\b([^>]*\bdata-dl=[^>]*)>([\s\S]*?)<\/a>/g;
    let m;
    let lastIndex = 0;
    let currentEp = null;
    while ((m = tagRegex.exec(html)) !== null) {
      const between = html.slice(lastIndex, m.index);
      lastIndex = m.index + m[0].length;
      const epHeader =
        between.match(/Episode\s*(\d+)\b/i) ||
        between.match(/data-player-episode-id=["'][^"']*episode-(\d+)["']/i);
      if (epHeader) {
        currentEp = parseInt(epHeader[1], 10);
      }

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
      const isHevc = /HEVC/i.test(label);
      const size = label.match(/\b(\d+(?:\.\d+)?\s*(?:GB|MB))\b/i)?.[1] || "";
      allDl.push({
        ep: currentEp,
        q,
        isHevc,
        label: size ? `${q} (${size})` : q,
        url: cleanUrl
      });
      if (allDl.length >= 80) break;
    }

    const packCandidates = allDl.filter((d) => d.ep === null).slice(0, 4);
    const initialCandidates = packCandidates.length > 0 ? packCandidates : allDl.slice(0, 4);

    const epItems = allDl.filter((d) => d.ep !== null);
    const selectedEps = [];
    if (epItems.length > 0) {
      const byEp = new Map();
      for (const item of epItems) {
        if (!byEp.has(item.ep)) byEp.set(item.ep, []);
        byEp.get(item.ep).push(item);
      }
      for (const [epNum, items] of byEp.entries()) {
        if (selectedEps.length >= 8) break;
        const pick =
          items.find((x) => x.q === "720p" && !x.isHevc) ||
          items.find((x) => x.q === "480p") ||
          items.find((x) => x.q === "720p") ||
          items[0];
        if (pick) selectedEps.push({ epNum, ...pick });
      }
    }

    const iframeMatch =
      html.match(/<iframe[^>]*id=["']mlbdHdFrame["'][^>]*src=["']([^"']+)["']/i) ||
      html.match(/<iframe[^>]*src=["'](\/p\/[^"']+)["']/i);

    const fetchPd2 = async () => {
      if (!iframeMatch) return [];
      try {
        const playerUrl = normalizeUrl(iframeMatch[1], base);
        const pRes = await fetchWithTimeout(
          playerUrl,
          { headers: { "User-Agent": BROWSER_UA, Referer: targetUrl }, redirect: "follow" },
          4500
        );
        if (!pRes.ok) return [];
        const pHtml = await pRes.text();
        const pd2Match = pHtml.match(/window\.__PD2\s*=\s*(\{[\s\S]*?\});/);
        if (!pd2Match) return [];
        const pd2 = JSON.parse(pd2Match[1]);
        const eps = Array.isArray(pd2.episodes) ? pd2.episodes : [];
        const rawEps = eps.slice(0, 12).map((ep, i) => ({
          epNum: ep.number || i + 1,
          mp4: /^https:\/\/[^\s"'<>]+$/.test((ep.mp4 || "").trim()) ? ep.mp4.trim() : "",
          master: /^https:\/\/[^\s"'<>]+$/.test((ep.master || "").trim()) ? ep.master.trim() : ""
        }));
        return await Promise.all(
          rawEps.map(async (item) => {
            if (item.mp4 && item.master) {
              try {
                const hr = await fetchWithTimeout(item.mp4, { method: "HEAD" }, 2000);
                if (hr.status === 403 || hr.status === 404 || hr.status === 410) {
                  return { ...item, mp4: "" };
                }
              } catch {
                // keep mp4 on timeout
              }
            }
            return item;
          })
        );
      } catch {
        return [];
      }
    };

    // Resolve movie/season packs, episodes, and __PD2 player streams in parallel
    const [resolvedPacks, resolvedEps, pd2Eps] = await Promise.all([
      Promise.all(
        initialCandidates.map(async (dl) => ({
          label: dl.label,
          url: dl.url.includes("/file/") ? await resolveDirectFileUrl(dl.url, base, targetUrl) : dl.url
        }))
      ),
      Promise.all(
        selectedEps.map(async (ep) => ({
          epNum: ep.epNum,
          label: `Ep ${ep.epNum} • ${ep.label}`,
          url: ep.url.includes("/file/") ? await resolveDirectFileUrl(ep.url, base, targetUrl) : ep.url
        }))
      ),
      fetchPd2()
    ]);

    const pd2ByEp = new Map(pd2Eps.map((e) => [e.epNum, e]));
    const directPacks = resolvedPacks.filter((d) => !d.url.includes("/file/"));
    const epDownloadsFromHtml = await Promise.all(
      resolvedEps
        .filter((r) => !r.url.includes("/file/"))
        .map(async (r) => {
          const stream = pd2ByEp.get(r.epNum);
          const streamUrl = stream ? stream.mp4 || stream.master : "";
          let finalUrl = r.url;
          if (streamUrl && finalUrl.includes("/d/")) {
            try {
              const hr = await fetchWithTimeout(finalUrl, { method: "HEAD" }, 2000);
              if (hr.status === 403 || hr.status === 404 || hr.status === 410) {
                finalUrl = streamUrl;
              }
            } catch {
              // keep original on network timeout
            }
          }
          return {
            label: r.label,
            url: finalUrl,
            ...(streamUrl ? { streamUrl } : {})
          };
        })
    );

    // Fallback: extract direct Episode MP4 links from __PD2 player iframe
    const episodeDownloads = [];
    if (epDownloadsFromHtml.length === 0 && pd2Eps.length > 0) {
      if (pd2Eps.length > 1 || targetUrl.includes("/series/") || targetUrl.includes("/drama/")) {
        for (let i = 0; i < pd2Eps.length && episodeDownloads.length < 12; i++) {
          const ep = pd2Eps[i];
          const playLink = ep.mp4 || ep.master;
          if (playLink) {
            episodeDownloads.push({
              label: `Ep ${ep.epNum} (${ep.mp4 ? "MP4" : "HLS"})`,
              url: ep.mp4 || ep.master,
              streamUrl: playLink
            });
          }
        }
      } else if (pd2Eps.length === 1 && (pd2Eps[0].mp4 || pd2Eps[0].master) && directPacks.length === 0) {
        const playLink = pd2Eps[0].mp4 || pd2Eps[0].master;
        episodeDownloads.push({
          label: "Direct MP4 (HD)",
          url: playLink,
          streamUrl: playLink
        });
      }
    }

    // Only include direct CDN/MP4 links (unresolved /file/ links are blocked in India)
    const allEpisodes = epDownloadsFromHtml.length > 0 ? epDownloadsFromHtml : episodeDownloads;
    const downloads =
      allEpisodes.length > 0
        ? [...allEpisodes, ...directPacks]
        : directPacks;

    const pd2FirstStream = pd2Eps[0] ? pd2Eps[0].mp4 || pd2Eps[0].master : "";
    const watchPick =
      downloads.find((d) => /MP4|720p/i.test(d.label)) ||
      downloads.find((d) => /480p/i.test(d.label)) ||
      downloads[0];
    const watchUrl = pd2FirstStream || (watchPick ? watchPick.streamUrl || watchPick.url : "");

    return {
      title,
      poster,
      language,
      quality,
      resolution,
      pageUrl: targetUrl,
      watchUrl,
      downloads
    };
  } catch {
    return null;
  }
}

export async function tgCall(token, method, payload) {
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
  if (details.downloads.length > 0) {
    msg += `\n👇 <b>Watch Online or Download:</b>`;
  } else {
    msg += `\n⚠️ <i>Is movie/series ka direct download server abhi restore ho raha hai. Thodi der baad try karein ya koi aur result select karein.</i>`;
  }
  return msg;
}

function buildKeyboard(details, otherResults = []) {
  const rows = [];
  const botBase = (process.env.BOT_BASE_URL || "https://cinevant-telegram-bot.vercel.app").replace(/\/$/, "");

  if (details.watchUrl) {
    const pParam = details.poster ? `&p=${encodeURIComponent(details.poster)}` : "";
    const hasEpisodes = details.downloads.some((d) => /^Ep\s*\d+/i.test(d.label));
    const pageParam = hasEpisodes && details.pageUrl ? `&page=${encodeURIComponent(details.pageUrl)}` : "";
    rows.push([
      {
        text: "▶️ Watch Online (Player)",
        url: `${botBase}/watch?u=${encodeURIComponent(details.watchUrl)}&t=${encodeURIComponent(details.title)}${pParam}${pageParam}`
      }
    ]);
  }

  for (let i = 0; i < details.downloads.length; i += 2) {
    const row = details.downloads.slice(i, i + 2).map((d) => ({
      text: `📥 ${d.label}`,
      url: d.url
    }));
    rows.push(row);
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

export async function sendMovieResponse(token, chatId, replyToMessageId, details, otherResults = []) {
  const text = buildTextMessage(details);
  const reply_markup = buildKeyboard(details, otherResults);

  const isSupportedPhoto = details.poster && details.poster.startsWith("http") && !/\.webp(\?|$)/i.test(details.poster);
  if (isSupportedPhoto) {
    const photoRes = await tgCall(token, "sendPhoto", {
      chat_id: chatId,
      photo: details.poster,
      caption: text,
      parse_mode: "HTML",
      reply_to_message_id: replyToMessageId,
      reply_markup
    });
    if (photoRes.ok) return photoRes;

    if (/reply/i.test(photoRes.description || "")) {
      const photoRes2 = await tgCall(token, "sendPhoto", {
        chat_id: chatId,
        photo: details.poster,
        caption: text,
        parse_mode: "HTML",
        reply_markup
      });
      if (photoRes2.ok) return photoRes2;
    }
  }

  const res = await tgCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_to_message_id: replyToMessageId,
    reply_markup
  });
  if (res.ok) return res;

  const res2 = await tgCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup
  });
  if (res2.ok) return res2;

  const linksText = details.downloads.map((d) => `📥 ${d.label}: ${d.url}`).join("\n");
  return tgCall(token, "sendMessage", {
    chat_id: chatId,
    disable_web_page_preview: true,
    text: `🎬 ${details.title}\n\n${linksText}\n\n🌐 ${details.pageUrl}`
  });
}

export async function handleUpdate(token, update) {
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
          "Kisi bhi Movie ya Web Series ka naam bhejein (jaise <code>Pushpa 2</code> ya <code>Kill</code>) — main turant uski <b>Quality & Download Links</b> bhejunga!"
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

    const qLower = query.toLowerCase();
    const matching = results.filter((r) => r.title.toLowerCase().includes(qLower));
    const toShow = (matching.length > 0 ? matching : results).slice(0, 6);

    if (toShow.length === 1) {
      const topMatch = toShow[0];
      const details = await getMovieDetails(topMatch.link);
      if (!details) {
        await tgCall(token, "sendMessage", {
          chat_id: chatId,
          reply_to_message_id: msg.message_id,
          text: `⚠️ "${topMatch.title}" load karne me error aaya, dubara try karein.`
        });
        return;
      }
      await sendMovieResponse(token, chatId, msg.message_id, details, []);
      return;
    }

    // Show all matching results with poster + Watch & Download button
    for (let i = 0; i < toShow.length; i++) {
      const item = toShow[i];
      const slug = (item.path || "").replace(/[^\x20-\x7E]/g, "").slice(0, 58);
      if (!slug) continue;

      let caption = `🎬 <b>${escapeTgHtml(item.title)}</b>\n`;
      if (item.quality) caption += `📺 <b>Quality:</b> ${escapeTgHtml(item.quality)}\n`;
      if (item.language) caption += `🗣️ <b>Language:</b> ${escapeTgHtml(item.language)}\n`;

      const reply_markup = {
        inline_keyboard: [[{ text: "📥 Watch & Download Links", callback_data: `mv:${slug}` }]]
      };

      const validPoster = item.poster && item.poster.startsWith("http") && !/\.webp(\?|$)/i.test(item.poster);
      let sent = false;
      if (validPoster) {
        const pr = await tgCall(token, "sendPhoto", {
          chat_id: chatId,
          photo: item.poster,
          caption,
          parse_mode: "HTML",
          ...(i === 0 ? { reply_to_message_id: msg.message_id } : {}),
          reply_markup
        });
        sent = !!pr.ok;
      }
      if (!sent) {
        await tgCall(token, "sendMessage", {
          chat_id: chatId,
          text: caption,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          ...(i === 0 ? { reply_to_message_id: msg.message_id } : {}),
          reply_markup
        });
      }
    }
  } catch (e) {
    console.error("handleUpdate error:", e);
  }
}
