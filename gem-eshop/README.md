# GEMCambo storefront

A responsive React, TypeScript, Vite, and Tailwind CSS storefront inspired by a Cambodian digital goods catalog. The product catalog, KHQR payment steps, and cart are front-end demo interactions; checkout and account services are not connected to a backend.

The storefront supports English and Khmer. Use the language toggle in the header to switch languages; your preference is saved in the browser.
Login and signup are demo-only forms. Checkout creates a local order marked as awaiting payment; order history is saved in the browser and no payment or authentication service is connected.

Available routes are `/`, `/login`, `/signup`, `/checkout`, and `/orders`.

## Project structure

- `src/pages/` contains page-level composition and storefront state.
- `src/components/` contains reusable interface pieces and storefront sections.
- `src/i18n.tsx` contains the language provider and English/Khmer translations.
- `src/data/` contains product and category catalog data.
- `src/types/` contains shared store and cart types.
- `src/utils/` contains shared formatting helpers.

## Run locally

```sh
npm install
npm run dev
```

## Validate

```sh
npm run build
npm run lint
```
