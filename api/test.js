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
      const dl0 = details.downloads?.[0]?.url;
      let fslStatus = null, fslLinks = [];
      if (dl0 && dl0.includes("/file/")) {
        const dr = await fetch(dl0, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: details.pageUrl } });
        const dtxt = await dr.text();
        const arowMatches = [...dtxt.matchAll(/<a[^>]+dlh-arow[^>]*>/gi)].map(m => m[0].replace(/\s+/g, " "));
        const pMatches = [...txt.matchAll(/href=["'](\/p\/[^"']+)["']/gi)].slice(0, 5).map(m => m[1]);
        fileDebug = { dl0, arowCount: arowMatches.length, arowMatches, pMatches };
      }
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
