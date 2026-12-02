/**
 * Frontend runtime configuration, read once from Vite's `import.meta.env`.
 * Only `VITE_*` variables reach the browser bundle, so never put secrets here;
 * API secrets live in backend/.env.
 */

/**
 * Origin of the Express API, without a trailing slash. Empty (the default) means the same
 * origin as the page: in development Vite proxies /api to the backend (see vite.config.ts),
 * which avoids CORS and cookie issues. Set VITE_API_BASE_URL only when the API is hosted on
 * a different domain in production.
 */
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')

export const config = {
  apiBaseUrl,
  isDev: import.meta.env.DEV,
} as const
