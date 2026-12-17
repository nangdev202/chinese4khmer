// Telegram keeps at most 4096 characters under one key, so long progress is split
const CHUNK = 4000;
export function split(KEY: string, raw: string): Record<string, string> {
  const n = Math.ceil(raw.length / CHUNK);
  const parts = Array.from({ length: n }, (_, i) => [`${KEY}_${i}`, raw.slice(i * CHUNK, (i + 1) * CHUNK)]);
  return Object.fromEntries([...parts, [KEY, `parts:${n}`]]);
}
export async function join(KEY: string, get: (key: string) => Promise<string>): Promise<string> {
  const head = await get(KEY);
  const n = /^parts:(\d+)$/.exec(head)?.[1];
  if (!n) return head; // saved before progress was split
  return (await Promise.all(Array.from({ length: Number(n) }, (_, i) => get(`${KEY}_${i}`)))).join('');
}
