export const config = {
  runtime: "edge"
};

export default async function handler(req) {
  const { searchParams } = new URL(req.url);
  const rawUrl = (searchParams.get("u") || "").trim();
  const title = (searchParams.get("t") || "movie").trim().replace(/[^a-zA-Z0-9._ -]/g, "");

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return new Response("Invalid URL", { status: 400 });
  }

  if (parsed.protocol !== "https:") {
    return new Response("Only HTTPS URLs are supported", { status: 400 });
  }

  const upstreamHeaders = new Headers();
  upstreamHeaders.set(
    "User-Agent",
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"
  );
  const range = req.headers.get("range");
  if (range) {
    upstreamHeaders.set("Range", range);
  }

  const upstream = await fetch(parsed.toString(), {
    method: req.method === "HEAD" ? "HEAD" : "GET",
    headers: upstreamHeaders,
    redirect: "follow"
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new Response(`Upstream error: ${upstream.status}`, { status: upstream.status });
  }

  const headers = new Headers();
  const copyHeaders = [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "etag",
    "last-modified"
  ];
  for (const h of copyHeaders) {
    const val = upstream.headers.get(h);
    if (val) headers.set(h, val);
  }

  const isPlay = searchParams.get("play") === "1";
  if (isPlay) {
    headers.set("content-disposition", "inline");
  } else {
    const disp = upstream.headers.get("content-disposition");
    if (disp) {
      headers.set("content-disposition", disp);
    } else {
      headers.set("content-disposition", `attachment; filename="${title || "video"}.mkv"`);
    }
  }
  headers.set("cache-control", "no-store");

  return new Response(req.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers
  });
}
