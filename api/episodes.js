import { getMovieDetails } from "../lib/bot.js";

export default async function handler(req, res) {
  const rawPage = typeof req.query.page === "string" ? req.query.page.trim() : "";

  let parsed;
  try {
    parsed = new URL(rawPage);
  } catch {
    return res.status(400).json({ error: "Invalid page URL" });
  }

  if (parsed.protocol !== "https:" || !parsed.hostname.includes("movielinkbd.")) {
    return res.status(400).json({ error: "Unsupported host" });
  }

  const details = await getMovieDetails(parsed.toString());
  if (!details) {
    return res.status(404).json({ episodes: [] });
  }

  const episodes = details.downloads.filter((d) => /^Ep\s*\d+/i.test(d.label));
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  return res.status(200).json({
    title: details.title,
    episodes: episodes.length > 0 ? episodes : details.downloads
  });
}
