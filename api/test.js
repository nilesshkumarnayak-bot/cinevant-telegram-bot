import { searchMovies, getMovieDetails, decodeDataDl } from "../lib/bot.js";

export default async function handler(req, res) {
  const q = req.query.q || "Kill";
  const { base, results, trace } = await searchMovies(q);
  const details = results[0] ? await getMovieDetails(results[0].link) : null;

  let debug = null;
  if (req.query.debug === "1" && details?.pageUrl) {
    const r = await fetch(details.pageUrl, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: base + "/" } });
    const html = await r.text();
    const matches = [...html.matchAll(/<a\b([^>]*\bdata-dl=[^>]*)>([\s\S]*?)<\/a>/g)];
    let lastIndex = 0, currentEp = null;
    let ep1Url = null;
    for (const m of matches) {
      const between = html.slice(lastIndex, m.index);
      lastIndex = m.index + m[0].length;
      const epHeader = between.match(/Episode\s*(\d+)\b/i) || between.match(/data-player-episode-id=["'][^"']*episode-(\d+)["']/i);
      if (epHeader) currentEp = parseInt(epHeader[1], 10);
      if (currentEp === 1 && !ep1Url && m[2].includes("720p")) {
        const attrs = m[1];
        const dl = attrs.match(/data-dl=["']([^"']+)["']/)?.[1] || "";
        const ds = attrs.match(/data-ds=["']([^"']+)["']/)?.[1] || "";
        const dr = parseInt(attrs.match(/data-dr=["'](\d+)["']/)?.[1] || "0", 10);
        const dec = decodeDataDl(dl, ds, dr);
        ep1Url = dec.startsWith("/") ? base + dec : dec;
      }
    }
    let erStatus = null, erFinalUrl = null, etxtUrls = [], etxtAs = [];
    if (ep1Url) {
      const er = await fetch(ep1Url, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: details.pageUrl }, redirect: "follow" });
      erStatus = er.status;
      erFinalUrl = er.url;
      const etxt = await er.text();
      etxtUrls = [...etxt.matchAll(/https?:\/\/[^\s"'<>]+/g)].map(m => m[0]).filter(u => !u.includes("movielinkbd.com/cdn") && !u.includes("fonts.") && !u.includes("jsdelivr") && !u.includes("cloudflare")).slice(0, 15);
      etxtAs = [...etxt.matchAll(/<a\b[^>]*>/gi)].map(m => m[0].replace(/\s+/g, " ")).slice(0, 10);
    }
    debug = { ep1Url, erStatus, erFinalUrl, etxtUrls, etxtAs };
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, debug });
}
