import { handleUpdate } from "../lib/bot.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).send("✅ MovieLinkBD Bot Webhook Ready!");
  }
  const token = process.env.BOT_TOKEN;
  if (!token) return res.status(500).send("Missing BOT_TOKEN");

  await handleUpdate(token, req.body || {});
  return res.status(200).send("OK");
}
