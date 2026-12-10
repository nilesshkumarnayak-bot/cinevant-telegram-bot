import { searchMovies, getMovieDetails } from "../lib/bot.js";

export default async function handler(req, res) {
  const q = req.query.q || "Kill";
  const { base, results, trace } = await searchMovies(q);
  const details = results[0] ? await getMovieDetails(results[0].link) : null;

  let fileDebug = null;
  if (req.query.debug === "1" && details?.downloads?.[0]?.url) {
    try {
      const r = await fetch(details.downloads[0].url, {
        headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: details.pageUrl }
      });
      const txt = await r.text();
      fileDebug = {
        status: r.status,
        len: txt.length,
        hasDlh: txt.includes("dlh-arow"),
        hosts: [...txt.matchAll(/data-host=["']([^"']+)["']/g)].map((m) => m[1]),
        dataG: txt.includes("data-g"),
        snippet: txt.match(/<a[^>]+dlh-arow[^>]*>[\s\S]{0,200}/)?.[0] || txt.slice(0, 400)
      };
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
