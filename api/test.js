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
        const allDlMatches = [...txt.matchAll(/<a\b([^>]*\bdata-dl=[^>]*)>([\s\S]*?)<\/a>/g)];
        const epHeadings = [...txt.matchAll(/(?:Episode\s*\d+|Ep\s*\d+|Season\s*\d+)[^<]{0,40}/gi)].map(m => m[0].trim()).slice(0, 10);
        // Decode index 6 (first episode link) using a quick call to resolve or fetch
        let ep0Sample = null;
        if (allDlMatches[6]) {
          const attrs = allDlMatches[6][1];
          const dl = attrs.match(/data-dl=["']([^"']+)["']/)?.[1];
          const ds = attrs.match(/data-ds=["']([^"']+)["']/)?.[1] || "";
          const dr = parseInt(attrs.match(/data-dr=["'](\d+)["']/)?.[1] || "0", 10);
          ep0Sample = { label: allDlMatches[6][2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), dlLen: dl?.length, ds, dr };
        }
        fileDebug = { allDlLabelsCount: allDlMatches.length, epHeadings, ep0Sample };
      }
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
