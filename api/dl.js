function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default function handler(req, res) {
  const rawUrl = typeof req.query.u === "string" ? req.query.u.trim() : "";
  const title = typeof req.query.t === "string" ? req.query.t.trim() : "Movie Download";

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).send("Invalid download URL");
  }

  if (parsed.protocol !== "https:") {
    return res.status(400).send("Only HTTPS URLs are supported");
  }

  const targetUrl = parsed.toString();
  const isUnresolvedGateway =
    parsed.hostname.includes("movielinkbd.") && parsed.pathname.startsWith("/file/");

  const host = req.headers.host || "cinevant-telegram-bot.vercel.app";
  const streamUrl = `https://${host}/stream?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}`;
  const finalDownloadUrl = isUnresolvedGateway ? targetUrl : streamUrl;

  const ua = req.headers["user-agent"] || "";
  const isAndroidWebView = /Android/i.test(ua) && (/;\s*wv\)/i.test(ua) || /Telegram/i.test(ua));

  // If opened directly in Chrome / external browser / 1DM, redirect immediately to the Edge stream proxy
  if (!isAndroidWebView && !isUnresolvedGateway) {
    res.setHeader("Cache-Control", "no-store");
    return res.redirect(302, finalDownloadUrl);
  }

  const chromeIntentUrl = `intent://${host}/stream?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(finalDownloadUrl)};end`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0b0f19;
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: #131a2a;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 18px;
      padding: 24px;
      text-align: center;
      box-shadow: 0 20px 50px rgba(0,0,0,0.45);
    }
    h1 { font-size: 18px; margin: 0 0 8px; line-height: 1.4; }
    p { font-size: 13px; color: #94a3b8; margin: 0 0 20px; line-height: 1.5; }
    .btn {
      display: block;
      width: 100%;
      padding: 14px 16px;
      margin-bottom: 12px;
      border-radius: 12px;
      font-size: 15px;
      font-weight: 700;
      text-decoration: none;
      border: none;
      cursor: pointer;
      box-sizing: border-box;
    }
    .btn-primary { background: #e11d48; color: #fff; }
    .btn-secondary { background: #1e293b; color: #e2e8f0; border: 1px solid rgba(255,255,255,0.12); }
    .tip {
      margin-top: 14px;
      font-size: 12px;
      color: #cbd5e1;
      background: rgba(255,255,255,0.05);
      padding: 10px 12px;
      border-radius: 10px;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>🎬 ${escapeHtml(title)}</h1>
    ${
      isUnresolvedGateway
        ? `<p>⚠️ Is movie/episode ka high-speed direct server abhi MovieLinkBD par restore ho raha hai. Thodi der baad try karein ya niche button se page check karein.</p>
           <a class="btn btn-primary" href="${escapeHtml(targetUrl)}">🌐 Open Server Page</a>`
        : `<p>Chrome mein direct download start karne ke liye niche button par tap karein:</p>
           <a class="btn btn-primary" href="${escapeHtml(chromeIntentUrl)}">🚀 Open in Chrome & Download</a>
           <a class="btn btn-secondary" href="${escapeHtml(streamUrl)}" download>⬇️ Download Here (Proxy)</a>
           <a class="btn btn-secondary" href="${escapeHtml(targetUrl)}" download>⚡ Direct CDN Link</a>
           <button class="btn btn-secondary" onclick="copyLink()">📋 Copy Direct Link</button>
           <div id="status" class="tip">Agar Chrome automatic open na ho toh upar <b>⋮ (3-dots)</b> → <b>Open in Chrome</b> par tap karein.</div>`
    }
  </div>
  <script>
    function copyLink() {
      var url = ${JSON.stringify(streamUrl)};
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function() {
          document.getElementById("status").innerText = "✅ Link copied! Ab Chrome mein paste karke download karein.";
        });
      }
    }
    ${
      isUnresolvedGateway
        ? ""
        : `setTimeout(function() { window.location.href = ${JSON.stringify(chromeIntentUrl)}; }, 350);`
    }
  </script>
</body>
</html>`);
}
