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
        const allDlLabels = [...txt.matchAll(/<a\b([^>]*\bdata-dl=[^>]*)>([\s\S]*?)<\/a>/g)].map(m => m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
        const iframes = [...txt.matchAll(/<iframe[^>]+>/gi)].map(m => m[0]);
        const tgPath = dtxt.match(/<a[^>]+href=["'](\/file\/[^"']+)["'][^>]*>/i)?.[1];
        let tgFinal = null, tgBodySnippet = null;
        if (tgPath) {
          const tr = await fetch(base + tgPath, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)", Referer: dl0 }, redirect: "manual" });
          tgFinal = { status: tr.status, loc: tr.headers.get("location") };
          if (tr.status === 200) {
            const tb = await tr.text();
            tgBodySnippet = [...tb.matchAll(/https?:\/\/[^\s"'<>]+/g)].map(m => m[0]).filter(u => !u.includes("movielinkbd.com/cdn") && !u.includes("fonts.")).slice(0, 10);
          }
        }
        fileDebug = { allDlLabelsCount: allDlLabels.length, allDlLabels: allDlLabels.slice(0, 12), iframes, tgPath, tgFinal, tgBodySnippet };
      }
    } catch (e) {
      fileDebug = { err: String(e) };
    }
  }

  return res.status(200).json({ base, count: results.length, trace, first: details, fileDebug });
}
