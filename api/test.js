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
      const ifr = txt.match(/<iframe[^>]*src=["'](\/p\/[^"']+)["']/i)?.[1];
      let pStatus = null, pLen = 0, hasPd2 = false, epCount = 0;
      if (ifr) {
        const pr = await fetch(base + ifr, {
          headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: details.pageUrl }
        });
        pStatus = pr.status;
        const ptxt = await pr.text();
        pLen = ptxt.length;
        hasPd2 = ptxt.includes("window.__PD2");
        const m = ptxt.match(/window\.__PD2\s*=\s*(\{[\s\S]*?\});/);
        if (m) {
          try { epCount = JSON.parse(m[1]).episodes?.length || 0; } catch {}
        }
      }
      fileDebug = { ifr, pStatus, pLen, hasPd2, epCount };
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
