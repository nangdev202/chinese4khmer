// Points the Telegram bot at the webhook in api/telegram.mjs. Run once, or after changing the address:
//   npm run bot:setup
const { BOT_TOKEN, WEBAPP_URL, WEBHOOK_SECRET } = process.env;
if (!BOT_TOKEN || !WEBHOOK_SECRET || !WEBAPP_URL?.startsWith('https://')) {
  console.error('Set BOT_TOKEN, WEBHOOK_SECRET and an https:// WEBAPP_URL in .env');
  process.exit(1);
}

async function api(method, body = {}) {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

await api('setWebhook', {
  url: new URL('/api/telegram', WEBAPP_URL).href,
  secret_token: WEBHOOK_SECRET,
  allowed_updates: ['message'],
});
await api('setChatMenuButton', { menu_button: { type: 'web_app', text: 'English4Kids', web_app: { url: WEBAPP_URL } } });
await api('setMyCommands', { commands: [{ command: 'start', description: 'ចាប់ផ្ដើមរៀនភាសាអង់គ្លេស' }] });
const info = await api('getWebhookInfo');
console.log('Webhook set to', info.url, '| waiting updates:', info.pending_update_count, '| last error:', info.last_error_message ?? 'none');
