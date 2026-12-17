import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/telegram.mjs';

const call = async (headers, chatType = 'private') => {
  const res = { status: vi.fn(() => res), end: vi.fn() };
  await handler({ method: 'POST', headers, body: { message: { chat: { id: 7, type: chatType } } } }, res);
  return res.status.mock.calls[0][0];
};

describe('webhook', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const setup = () => {
    vi.stubEnv('WEBHOOK_SECRET', 's3cret');
    const fetch = vi.fn(async () => ({ json: async () => ({ ok: true }) }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };

  it('rejects requests without the secret', async () => {
    const fetch = setup();
    expect(await call({})).toBe(401);
    expect(await call({ 'x-telegram-bot-api-secret-token': 'wrong' })).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('replies to a private chat only', async () => {
    const fetch = setup();
    const ok = { 'x-telegram-bot-api-secret-token': 's3cret' };
    expect(await call(ok, 'group')).toBe(200);
    expect(fetch).not.toHaveBeenCalled();
    expect(await call(ok)).toBe(200);
    expect(fetch.mock.calls.map(([url]) => url.split('/').pop())).toEqual(['setChatMenuButton', 'sendMessage']);
  });
});
