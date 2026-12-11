import { searchMovies, getMovieDetails } from "../lib/bot.js";

export default async function handler(req, res) {
  const q = req.query.q || "Kill";
  const { base, results, trace } = await searchMovies(q);
  const details = results[0] ? await getMovieDetails(results[0].link) : null;

  return res.status(200).json({
    base,
    count: results.length,
    trace,
    matches: results.slice(0, 6).map((r) => ({ title: r.title, language: r.language, quality: r.quality, poster: r.poster })),
    first: details
  });
}
