import { searchMovies, getMovieDetails } from "../lib/bot.js";

export default async function handler(req, res) {
  const q = req.query.q || "Kill";
  const { base, results, trace } = await searchMovies(q);
  const details = results[0] ? await getMovieDetails(results[0].link) : null;

  let fileDebug = null;
  if (req.query.debug === "1" && details?.pageUrl) {
    try {
      const r = await fetch(details.pageUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: base + "/" }
      });
      const txt = await r.text();
      const rawP = txt.match(/\/p\/[A-Za-z0-9_-]{20,}/)?.[0] || null;
      const dl0 = details.downloads?.[0]?.url;
      let dlHosts = [], dlLinks = [];
      if (dl0 && dl0.includes("/file/")) {
        const dr = await fetch(dl0, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: details.pageUrl } });
        const dtxt = await dr.text();
        dlHosts = [...dtxt.matchAll(/data-host=["']([^"']+)["']/g)].map((m) => m[1]);
        dlLinks = [...dtxt.matchAll(/href=["'](https?:\/\/[^"']+)["']/g)].map((m) => m[1]).filter(u => !u.includes("movielinkbd.") && !u.includes("google") && !u.includes("jsdelivr") && !u.includes("cloudflare") && !u.includes("t.me")).slice(0, 5);
      }
      fileDebug = { rawP, dlHosts, dlLinks };
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
