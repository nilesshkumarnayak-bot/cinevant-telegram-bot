# 🎬 MovieLinkBD 24/7 Telegram Bot — Setup Guide

Ye bot **Cloudflare Workers** par chalta hai, matlab **100% Free** aur **24 Hours Online** (kabhi sleep ya band nahi hota, koi VPS nahi chahiye).

---

## Step 1: Telegram Bot Banayein (`@BotFather`)
1. Telegram par **`@BotFather`** search karke open karein.
2. `/newbot` bhejein aur apne bot ka naam & username (`..._bot`) set karein.
3. Jo **Bot Token** mile usse copy kar lein.
4. *(Group ke liye zaroori)* `@BotFather` me `/setprivacy` bhejein → apna bot select karein → **`Disable`** select karein (taaki bot group ke saare messages padh sake).

---

## Step 2: Cloudflare Worker Deploy Karein (2 Minute)
Aap bina laptop ke apne phone ke browser se bhi deploy kar sakte hain:

1. [dash.cloudflare.com](https://dash.cloudflare.com) par free account login/signup karein.
2. Left menu me **Workers & Pages** → **Create** → **Create Worker** par click karein → **Deploy** dabayein.
3. Ab **Edit Code** par click karein, purana code hata kar **`worker.js`** ka pura code paste karein, aur **Deploy** (top-right) par click karein.
4. Worker ke **Settings** → **Variables and Secrets** → **+ Add** par click karein:
   - **Type:** `Secret` (ya Text)
   - **Variable name:** `BOT_TOKEN`
   - **Value:** Apna Telegram Bot Token paste karein aur **Save/Deploy** karein.

---

## Step 3: Webhook Connect Karein (1 Click)
Apne Worker ka URL browser me open karein aur end me `/setup` lagayein:
```
https://your-worker-name.your-subdomain.workers.dev/setup
```
Screen par `"ok": true, "description": "Webhook was set"` dikhega — bas bot **24/7 LIVE** ho gaya! 🎉

---

## Step 4: Channel & Group me Add Karein
- Telegram **Channel** me direct subscribers message nahi bhej sakte, isliye:
  1. Apne **Channel Settings → Discussion** me ek **Group** link karein.
  2. Bot ko apne **Channel** aur **Linked Group** dono me **Admin** add karein (`Post Messages` permission ke saath).
- Ab koi bhi user Group me ya Bot ke DM me movie ka naam bhejega (e.g. `Pushpa 2`, `Panchayat`, `Kalki`), bot turant **Poster + IMDb + Direct 480p/720p/1080p Download Buttons** bhej dega!
