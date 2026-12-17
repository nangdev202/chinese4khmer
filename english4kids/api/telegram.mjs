// Telegram webhook, run by Vercel at /api/telegram. Needs BOT_TOKEN, WEBAPP_URL and WEBHOOK_SECRET.

async function api(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) console.error(`${method}: ${data.description}`);
}

export default async function handler(req, res) {
  // Telegram sends the secret chosen in setWebhook; anyone else is turned away
  const secret = process.env.WEBHOOK_SECRET;
  if (req.method !== 'POST' || !secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) {
    return res.status(401).end();
  }

  const message = req.body?.message;
  if (message?.chat?.type === 'private') {
    const web_app = { url: process.env.WEBAPP_URL };
    await api('setChatMenuButton', { chat_id: message.chat.id, menu_button: { type: 'web_app', text: 'English4Kids', web_app } });
    await api('sendMessage', {
      chat_id: message.chat.id,
      text: 'សួស្តី! 👋 តោះរៀនអង់គ្លេស គណិត ខ្មែរ និងតក្ក ហើយចិញ្ចឹមនាគ Koko។\nចុចប៊ូតុងខាងក្រោម ដើម្បីចាប់ផ្ដើម។',
      reply_markup: { inline_keyboard: [[{ text: '🐘 ចាប់ផ្ដើមរៀន', web_app }]] },
    });
  }
  // always 200 once authorised, so Telegram does not resend the same update
  res.status(200).end();
}
