# GEMCambo storefront (frontend)

React 19 + Vite + Tailwind storefront, in English and Khmer, with KHQR checkout.

## Run

```bash
npm install
cp .env.example .env      # usually nothing to change
npm run dev               # http://localhost:5173
```

Start the backend first (`cd ../backend && npm run dev`). In development the app calls `/api` on its own origin, and Vite proxies it to `http://localhost:3001` (override with `API_PROXY_TARGET`). Set `VITE_API_BASE_URL` only when the production API is on another domain.

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Vite dev server |
| `build` | Typecheck and bundle to `dist/` |
| `preview` | Serve `dist/` locally (with the same /api proxy) |
| `check` | Lint + typecheck |

## Structure

```
src/
├── main.tsx          # Entry
├── app/              # App.tsx (providers + error boundary), AppRoutes.tsx (routes, session, orders, cart)
├── api/              # Typed API client: one module per backend route group
├── config/env.ts     # Runtime config from import.meta.env
├── pages/            # Route-level pages (lazy loaded)
├── components/
│   ├── layout/       # Site layout, header, footer, account frame
│   ├── features/     # Auth dialog, cart drawer, product card/dialog, KHQR payment panel
│   ├── sections/     # Storefront home sections
│   └── ui/           # Logo, loader, toast, product art/icons, error boundary
├── hooks/            # useCart, useBakongPayment
├── i18n/             # Translations (en/km), LanguageProvider, useLanguage
├── styles/           # index.css (base), app.css (components)
├── types/store.ts    # Domain types; mirror backend/src/types/catalog.ts
├── data/             # Category presentation data
└── utils/            # Price formatting, product option helpers
```

## Panels

| Route | Who | What |
| --- | --- | --- |
| `/account` | Signed-in customers | Overview, orders (pay, delivered codes, timeline), wishlist, support tickets, profile & password |
| `/admin` | Administrators | Dashboard, orders & delivery, products, customers, support inbox, payments, settings & Telegram alert outbox |

Old links (`/orders`, `/profile`, `/wishlist`) redirect into `/account`. Shared panel UI lives in `src/components/panel/` and its styles in `src/styles/panel.css`. The account panel is translated (en/km); the admin panel is English.
