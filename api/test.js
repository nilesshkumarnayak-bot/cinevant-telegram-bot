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
        const fslPath = dtxt.match(/<a[^>]+href=["'](\/file\/[^"']+)["'][^>]*data-host=["']fsl["']/i)?.[1];
        if (fslPath) {
          const fr = await fetch(base + fslPath, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: dl0 } });
          fslStatus = fr.status;
          const ftxt = await fr.text();
          fslLinks = [...ftxt.matchAll(/href=["'](https?:\/\/[^"']+)["']/g)].map((m) => m[1]).filter(u => !u.includes("movielinkbd.") && !u.includes("google") && !u.includes("jsdelivr") && !u.includes("cloudflare") && !u.includes("t.me") && !u.includes("movielinkapp")).slice(0, 6);
        }
      }
      fileDebug = { fslStatus, fslLinks };
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
