const BROWSER_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

const ALLOWED_HOST_RE = /(?:^|\.)(?:movielinkbd|dramalinkbd|movielinkapp|movielink)\.[a-z0-9-]+$/i;

export default async function handler(req, res) {
  const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  const referer = typeof req.query.referer === "string" ? req.query.referer.trim() : "";

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).send("Invalid url");
  }

  if (parsed.protocol !== "https:" || !ALLOWED_HOST_RE.test(parsed.hostname)) {
    return res.status(403).send("Host not allowed");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: referer || `${parsed.origin}/`
      },
      redirect: "follow",
      signal: controller.signal
    });
    const text = await upstream.text();
    res.setHeader("X-Final-Url", upstream.url || parsed.toString());
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.status(upstream.status).send(text);
  } catch (e) {
    return res.status(502).send(String(e));
  } finally {
    clearTimeout(timer);
  }
}
