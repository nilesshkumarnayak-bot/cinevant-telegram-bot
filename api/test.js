import { searchMovies, getMovieDetails } from "../lib/bot.js";

export default async function handler(req, res) {
  const q = req.query.q || "Kill";
  const { base, results, trace } = await searchMovies(q);
  const details = results[0] ? await getMovieDetails(results[0].link) : null;

  let debug = null;
  if (req.query.debug === "1" && results[0]?.link) {
    const pageUrl = results[0].link.startsWith("/") ? base + results[0].link : results[0].link;
    const r = await fetch(pageUrl, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: base + "/" } });
    const html = await r.text();
    const { decodeDataDl } = await import("../lib/bot.js");
    const m = html.match(/<a\b([^>]*\bdata-dl=[^>]*)>/);
    if (m) {
      const attrs = m[1];
      const dl = attrs.match(/data-dl=["']([^"']+)["']/)?.[1] || "";
      const ds = attrs.match(/data-ds=["']([^"']+)["']/)?.[1] || "";
      const dr = parseInt(attrs.match(/data-dr=["'](\d+)["']/)?.[1] || "0", 10);
      const dec = decodeDataDl(dl, ds, dr);
      const fileUrl = dec.startsWith("/") ? base + dec : dec;
      const fr = await fetch(fileUrl, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: pageUrl } });
      const fhtml = await fr.text();
      const arows = [...fhtml.matchAll(/<a[^>]+href=["'](\/file\/[^"']+)["'][^>]*data-host=["']([^"']+)["']/gi)].map(x => ({ host: x[2], path: x[1] }));
      const resolved = [];
      for (const a of arows.slice(0, 5)) {
        const sr = await fetch(base + a.path, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: fileUrl }, redirect: "follow" });
        const stxt = await sr.text();
        const urls = [...stxt.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)].map(u => u[1]).filter(u => !u.includes("movielinkbd.com") && !u.includes("jsdelivr") && !u.includes("fonts.") && !u.includes("cloudflare") && !u.includes("t.me"));
        resolved.push({ host: a.host, finalUrl: sr.url, urls: urls.slice(0, 4) });
      }
      debug = { fileUrl, resolved };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, debug });
}
