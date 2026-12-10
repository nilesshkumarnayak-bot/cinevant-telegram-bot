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
    let ep1Arows = [], subUrls = [];
    if (ep1Url) {
      const er = await fetch(ep1Url, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: details.pageUrl } });
      const etxt = await er.text();
      ep1Arows = [...etxt.matchAll(/<a[^>]+dlh-arow[^>]*>/gi)].map(m => m[0].replace(/\s+/g, " "));
      const firstSub = etxt.match(/<a[^>]+href=["'](\/file\/[^"']+)["'][^>]*data-host=["'](?:fsl|oneclick|mp4-entry)["']/i)?.[1]
        || etxt.match(/<a[^>]+href=["'](\/file\/[^"']+)["'][^>]*dlh-arow/i)?.[1];
      if (firstSub) {
        const sr = await fetch(base + firstSub, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: ep1Url } });
        const stxt = await sr.text();
        subUrls = [...stxt.matchAll(/https?:\/\/[^\s"'<>]+/g)].map(m => m[0]).filter(u => !u.includes("movielinkbd.com/cdn") && !u.includes("fonts.") && !u.includes("jsdelivr") && !u.includes("cloudflare")).slice(0, 15);
      }
    }
    debug = { ep1Url, ep1Arows, subUrls };
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, debug });
}
