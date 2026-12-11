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
  const rawPage = typeof req.query.page === "string" ? req.query.page.trim() : "";

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).send("Invalid video URL");
  }

  if (parsed.protocol !== "https:") {
    return res.status(400).send("Only HTTPS URLs are supported");
  }

  const poster = rawPoster.startsWith("https://") ? rawPoster : "";
  const pageUrl = rawPage.startsWith("https://") ? rawPage : "";

  const targetUrl = parsed.toString();
  const host = req.headers.host || "cinevant-telegram-bot.vercel.app";
  const streamPlayUrl = `https://${host}/stream?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}&play=1`;
  const selfWatchUrl = `https://${host}/watch?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}${poster ? `&p=${encodeURIComponent(poster)}` : ""}${pageUrl ? `&page=${encodeURIComponent(pageUrl)}` : ""}`;
  const chromeIntentUrl = `intent://${host}/watch?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}${poster ? `&p=${encodeURIComponent(poster)}` : ""}${pageUrl ? `&page=${encodeURIComponent(pageUrl)}` : ""}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(selfWatchUrl)};end`;
  const mxIntentUrl = `intent://${host}/stream?u=${encodeURIComponent(targetUrl)}&t=${encodeURIComponent(title)}&play=1#Intent;scheme=https;type=video/*;package=com.mxtech.videoplayer.ad;S.title=${encodeURIComponent(title)};S.browser_fallback_url=${encodeURIComponent(selfWatchUrl)};end`;
  const vlcUrl = `vlc://${streamPlayUrl}`;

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
    .wrap { width: 100%; max-width: 860px; }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 8px;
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
    .spd, .ep-btn {
      padding: 7px 11px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.12);
      background: #0f172a;
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .spd.active, .ep-btn.active {
      background: #e11d48;
      border-color: #e11d48;
      color: #fff;
    }
    .ep-section {
      margin-top: 16px;
      padding: 12px;
      border-radius: 12px;
      background: #0e1422;
      border: 1px solid rgba(255,255,255,0.08);
    }
    .ep-title {
      font-size: 13px;
      font-weight: 700;
      color: #f1f5f9;
      margin-bottom: 10px;
    }
    .ep-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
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
    <h1 id="titleEl">🎬 ${escapeHtml(title)}</h1>
    <div class="player-box">
      <video id="video" controls autoplay playsinline preload="metadata" ${poster ? `poster="${escapeHtml(poster)}"` : ""}>
        <source id="vsrc" src="${escapeHtml(streamPlayUrl)}" />
        Your browser does not support HTML5 video playback.
      </video>
    </div>

    <div class="controls-bar">
      <button class="btn" onclick="seek(-10)">⏪ -10s</button>
      <button class="btn" onclick="seek(10)">⏩ +10s</button>
      <a id="dlBtn" class="btn btn-primary" href="${escapeHtml(targetUrl)}" download>⬇️ Direct Download</a>
      <a class="btn" href="${escapeHtml(chromeIntentUrl)}">🌐 Open in Chrome</a>
    </div>

    <div class="controls-bar">
      <a id="mxBtn" class="btn" href="${escapeHtml(mxIntentUrl)}">🎧 MX Player (Hindi Audio)</a>
      <a id="vlcBtn" class="btn" href="${escapeHtml(vlcUrl)}">🧡 VLC (Audio Switch)</a>
    </div>

    <div id="audioRow" class="speed-row" style="display:none;">
      <span class="speed-label">Audio:</span>
      <div id="audioBtns" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
    </div>

    <div class="speed-row">
      <span class="speed-label">Speed:</span>
      <button class="spd" onclick="setSpeed(0.75, this)">0.75x</button>
      <button class="spd active" onclick="setSpeed(1, this)">1x</button>
      <button class="spd" onclick="setSpeed(1.25, this)">1.25x</button>
      <button class="spd" onclick="setSpeed(1.5, this)">1.5x</button>
      <button class="spd" onclick="setSpeed(2, this)">2x</button>
    </div>

    <div id="epSection" class="ep-section" style="display:none;">
      <div class="ep-title">📺 Episodes</div>
      <div id="epGrid" class="ep-grid"></div>
    </div>

    <div id="status" class="status">
      Dual-Audio movies (jaise Dark) mein <b>Hindi / English</b> audio switch karne ke liye <b>MX Player</b> ya <b>VLC</b> par tap karein (Chrome player sirf default track play karta hai).
    </div>
  </div>

  <script>
    var v = document.getElementById("video");
    var baseTitle = ${JSON.stringify(title)};
    var pageUrl = ${JSON.stringify(pageUrl)};
    var host = ${JSON.stringify(host)};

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
    function playEpisode(ep, btn) {
      var epTitle = baseTitle + " - " + ep.label;
      var playSrc = ep.streamUrl || ep.url;
      var playPath = "/stream?u=" + encodeURIComponent(playSrc) + "&t=" + encodeURIComponent(epTitle) + "&play=1";
      var playUrl = "https://" + host + playPath;
      v.pause();
      document.getElementById("vsrc").src = playUrl;
      v.src = playUrl;
      v.load();
      v.play().catch(function(){});
      document.getElementById("dlBtn").href = ep.url;
      document.getElementById("vlcBtn").href = "vlc://" + playUrl;
      document.getElementById("mxBtn").href = "intent://" + host + playPath + "#Intent;scheme=https;type=video/*;package=com.mxtech.videoplayer.ad;S.title=" + encodeURIComponent(epTitle) + ";end";
      document.getElementById("titleEl").innerText = "🎬 " + baseTitle + " (" + ep.label + ")";
      var epBtns = document.querySelectorAll(".ep-btn");
      for (var i = 0; i < epBtns.length; i++) epBtns[i].classList.remove("active");
      if (btn) btn.classList.add("active");
    }
    v.addEventListener("loadedmetadata", function() {
      var tracks = v.audioTracks;
      var row = document.getElementById("audioRow");
      var box = document.getElementById("audioBtns");
      if (tracks && tracks.length > 1) {
        row.style.display = "flex";
        box.innerHTML = "";
        for (var i = 0; i < tracks.length; i++) {
          (function(idx) {
            var b = document.createElement("button");
            b.className = "spd" + (tracks[idx].enabled ? " active" : "");
            b.innerText = tracks[idx].label || tracks[idx].language || ("Track " + (idx + 1));
            b.onclick = function() {
              for (var j = 0; j < tracks.length; j++) tracks[j].enabled = (j === idx);
              var ab = box.querySelectorAll(".spd");
              for (var k = 0; k < ab.length; k++) ab[k].classList.remove("active");
              b.classList.add("active");
            };
            box.appendChild(b);
          })(i);
        }
      }
    });

    if (pageUrl) {
      fetch("/episodes?page=" + encodeURIComponent(pageUrl))
        .then(function(r) { return r.json(); })
        .then(function(data) {
          var eps = data && data.episodes ? data.episodes : [];
          if (eps.length > 1) {
            var sec = document.getElementById("epSection");
            var grid = document.getElementById("epGrid");
            sec.style.display = "block";
            eps.forEach(function(ep, idx) {
              var b = document.createElement("button");
              b.className = "ep-btn" + (idx === 0 ? " active" : "");
              b.innerText = ep.label;
              b.onclick = function() { playEpisode(ep, b); };
              grid.appendChild(b);
            });
          }
        })
        .catch(function(){});
    }

    v.addEventListener("error", function() {
      document.getElementById("status").innerHTML =
        "⚠️ In-app player mein yeh format play nahi ho paya. Niche <b>Open in Chrome</b> ya <b>Direct Download</b> par tap karein.";
    });
  </script>
</body>
</html>`);
}
