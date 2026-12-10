import { tgCall } from "../lib/bot.js";

export default async function handler(req, res) {
  const token = process.env.BOT_TOKEN;
  if (!token) return res.status(500).send("❌ BOT_TOKEN env var not set in Vercel!");
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers.host;
  const webhookUrl = `${proto}://${host}/webhook`;
  const tgRes = await tgCall(token, "setWebhook", { url: webhookUrl, drop_pending_updates: true });
  return res.status(200).json({ webhookUrl, telegramResponse: tgRes });
}
