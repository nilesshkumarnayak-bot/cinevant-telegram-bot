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
        const pageFileLinks = [...txt.matchAll(/href=["']([^"']*\/(?:file|p|episode|watch)\/[^"']+)["']/gi)].map(m => m[1]).slice(0, 15);
        const pageScripts = [...txt.matchAll(/<script[^>]*>([\s\S]{10,400}?)<\/script>/gi)].map(m => m[1].trim()).filter(s => !s.includes("gtag") && !s.includes("adsbygoogle")).slice(0, 5);
        const dtxtLinks = [...dtxt.matchAll(/href=["']([^"']+)["']/gi)].map(m => m[1]).filter(u => !u.endsWith(".css") && !u.endsWith(".png") && !u.endsWith(".ico")).slice(0, 15);
        fileDebug = { dl0, pageFileLinks, pageScripts, dtxtLinks };
      }
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
