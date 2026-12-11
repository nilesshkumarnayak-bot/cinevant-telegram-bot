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
  const title = typeof req.query.t === "string" ? req.query.t.trim() : "Cinevant Player";
  const rawPoster = typeof req.query.p === "string" ? req.query.p.trim() : "";

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).send("Invalid video URL");
  }

  if (parsed.protocol !== "https:") {
    return res.status(400).send("Only HTTPS URLs are supported");
  }

  let poster = "";
  if (rawPoster.startsWith("https://")) {
    poster = rawPoster;
  }

  const targetUrl = parsed.toString();
  const host = req.headers.host || "cinevant-telegram-bot.vercel.app";
  const streamPlayUrl = `https://${host}/stream?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}&play=1`;
  const selfWatchUrl = `https://${host}/watch?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}${poster ? `&p=${encodeURIComponent(poster)}` : ""}`;
  const chromeIntentUrl = `intent://${host}/watch?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(selfWatchUrl)};end`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: #070a12;
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 16px;
    }
    .wrap {
      width: 100%;
      max-width: 860px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 12px;
    }
    .brand {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #e11d48;
      text-transform: uppercase;
    }
    h1 {
      font-size: 17px;
      margin: 4px 0 12px;
      line-height: 1.35;
      color: #f1f5f9;
    }
    .player-box {
      width: 100%;
      background: #000;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.12);
      box-shadow: 0 20px 50px rgba(0,0,0,0.6);
    }
    video {
      width: 100%;
      max-height: 62vh;
      display: block;
      background: #000;
    }
    .controls-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
    }
    .btn {
      flex: 1 1 auto;
      padding: 11px 14px;
      border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.12);
      background: #131a2a;
      color: #e2e8f0;
      font-size: 13px;
      font-weight: 700;
      text-align: center;
      text-decoration: none;
      cursor: pointer;
    }
    .btn-primary {
      background: #e11d48;
      border-color: #e11d48;
      color: #fff;
    }
    .speed-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 10px;
      flex-wrap: wrap;
    }
    .speed-label {
      font-size: 12px;
      color: #94a3b8;
      margin-right: 4px;
    }
    .spd {
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.12);
      background: #0f172a;
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .spd.active {
      background: #e11d48;
      border-color: #e11d48;
      color: #fff;
    }
    .status {
      margin-top: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(255,255,255,0.05);
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <span class="brand">Cinevant Stream</span>
    </div>
    <h1>🎬 ${escapeHtml(title)}</h1>
    <div class="player-box">
      <video id="video" controls autoplay playsinline preload="metadata" ${poster ? `poster="${escapeHtml(poster)}"` : ""}>
        <source src="${escapeHtml(streamPlayUrl)}" />
        Your browser does not support HTML5 video playback.
      </video>
    </div>

    <div class="controls-bar">
      <button class="btn" onclick="seek(-10)">⏪ -10s</button>
      <button class="btn" onclick="seek(10)">⏩ +10s</button>
      <a class="btn btn-primary" href="${escapeHtml(targetUrl)}" download>⬇️ Direct Download</a>
      <a class="btn" href="${escapeHtml(chromeIntentUrl)}">🌐 Open in Chrome</a>
    </div>

    <div class="speed-row">
      <span class="speed-label">Speed:</span>
      <button class="spd" onclick="setSpeed(0.75, this)">0.75x</button>
      <button class="spd active" onclick="setSpeed(1, this)">1x</button>
      <button class="spd" onclick="setSpeed(1.25, this)">1.25x</button>
      <button class="spd" onclick="setSpeed(1.5, this)">1.5x</button>
      <button class="spd" onclick="setSpeed(2, this)">2x</button>
    </div>

    <div id="status" class="status">
      Agar video load na ho ya audio na aaye (kuch .mkv files mein), toh <b>Open in Chrome</b> ya <b>Direct Download</b> button par tap karein.
    </div>
  </div>

  <script>
    var v = document.getElementById("video");
    function seek(sec) {
      if (!isNaN(v.currentTime)) {
        v.currentTime = Math.max(0, v.currentTime + sec);
      }
    }
    function setSpeed(rate, btn) {
      v.playbackRate = rate;
      var btns = document.querySelectorAll(".spd");
      for (var i = 0; i < btns.length; i++) btns[i].classList.remove("active");
      btn.classList.add("active");
    }
    v.addEventListener("error", function() {
      document.getElementById("status").innerHTML =
        "⚠️ In-app player mein yeh format play nahi ho paya. Niche <b>Open in Chrome</b> ya <b>Direct Download</b> par tap karein.";
    });
  </script>
</body>
</html>`);
}
