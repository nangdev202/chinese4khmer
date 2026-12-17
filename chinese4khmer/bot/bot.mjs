// Minimal Telegram bot that opens the Mini App. No dependencies (Node 20.6+).
const { BOT_TOKEN, WEBAPP_URL } = process.env;
if (!BOT_TOKEN || !WEBAPP_URL?.startsWith('https://')) {
  console.error('Set BOT_TOKEN and an https:// WEBAPP_URL in .env');
  process.exit(1);
}

async function api(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

await api('setChatMenuButton', { menu_button: { type: 'web_app', text: 'រៀនចិន', web_app: { url: WEBAPP_URL } } });
await api('setMyCommands', { commands: [{ command: 'start', description: 'ចាប់ផ្ដើមរៀនភាសាចិន' }] });
console.log('Bot is running. Send /start to it in Telegram.');

let offset = 0;
for (;;) {
  try {
    const updates = await api('getUpdates', { offset, timeout: 50, allowed_updates: ['message'] });
    for (const { update_id, message } of updates) {
      offset = update_id + 1;
      if (message?.chat.type !== 'private') continue;
      // also set the button for this chat, in case the client still shows the old default
      await api('setChatMenuButton', {
        chat_id: message.chat.id,
        menu_button: { type: 'web_app', text: 'រៀនចិន', web_app: { url: WEBAPP_URL } },
      }).catch((e) => console.error(e.message));
      await api('sendMessage', {
        chat_id: message.chat.id,
        text: 'សួស្តី! 👋 តោះរៀនភាសាចិនជាភាសាខ្មែរ។\nចុចប៊ូតុងខាងក្រោម ដើម្បីចាប់ផ្ដើម។',
        reply_markup: { inline_keyboard: [[{ text: '🐼 ចាប់ផ្ដើមរៀន', web_app: { url: WEBAPP_URL } }]] },
      }).catch((e) => console.error(e.message));
    }
  } catch (e) {
    console.error(e.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
