import { searchMovies, getMovieDetails } from "../lib/bot.js";

export default async function handler(req, res) {
  const q = req.query.q || "Kill";
  const { base, results, trace } = await searchMovies(q);
  const details = results[0] ? await getMovieDetails(results[0].link) : null;

  let pd2Debug = null;
  if (req.query.debug === "1" && details?.pageUrl) {
    const r = await fetch(details.pageUrl, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: base + "/" } });
    const html = await r.text();
    const iframeMatch = html.match(/<iframe[^>]*id=["']mlbdHdFrame["'][^>]*src=["']([^"']+)["']/i) || html.match(/<iframe[^>]*src=["'](\/p\/[^"']+)["']/i);
    if (iframeMatch) {
      const pUrl = iframeMatch[1].startsWith("/") ? base + iframeMatch[1] : iframeMatch[1];
      const pr = await fetch(pUrl, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: details.pageUrl } });
      const phtml = await pr.text();
      const m = phtml.match(/window\.__PD2\s*=\s*(\{[\s\S]*?\});/);
      if (m) {
        const pd2 = JSON.parse(m[1]);
        pd2Debug = { epCount: pd2.episodes?.length, ep0: pd2.episodes?.[0] };
      }
    }
  }

  return res.status(200).json({
    base,
    count: results.length,
    trace,
    matches: results.slice(0, 6).map((r) => ({ title: r.title, language: r.language, quality: r.quality, poster: r.poster })),
    first: details,
    pd2Debug
  });
}
