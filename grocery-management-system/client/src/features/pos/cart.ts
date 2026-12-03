import type { PriceType, Product, ProductUnit, SaleInput } from "@grocery/shared";

/** One cart row: a product sold in one of its units (bottle, pack, carton…). */
export type CartLine = {
  productUnitId: string;
  productId: string;
  name: string;
  sku: string;
  unitSymbol: string;
  allowsDecimal: boolean;
  conversionToBase: number;
  /** Price per unit in KHR for the current sale type. */
  unitPriceKhr: number;
  taxRate: number;
  /** Stock on hand in base units when the line was added. */
  stockBase: number;
  quantity: number;
  /** Line discount in KHR. */
  discount: number;
};

const riel = (value: number) => Math.round(value);

/** Unit price in KHR for a sale type (falls back to retail), like the server's quoteSale. */
export function unitPriceKhr(unit: ProductUnit, saleType: PriceType, usdRate: number) {
  const price = (saleType === "WHOLESALE" ? unit.wholesalePrice : null) ?? unit.retailPrice;
  if (!price) return null;
  return riel(price.currencyCode === "USD" ? price.amount * usdRate : price.amount);
}

export const sellableUnits = (product: Product) => product.units.filter((u) => u.canSell && u.retailPrice);

export function lineFor(product: Product, unit: ProductUnit, saleType: PriceType, usdRate: number, quantity = 1): CartLine | null {
  const price = unitPriceKhr(unit, saleType, usdRate);
  if (price === null) return null;
  return {
    productUnitId: unit.id,
    productId: product.id,
    name: product.name,
    sku: product.sku,
    unitSymbol: unit.unitSymbol,
    allowsDecimal: unit.allowsDecimal,
    conversionToBase: unit.conversionToBase,
    unitPriceKhr: price,
    taxRate: product.taxRate,
    stockBase: product.stockOnHand,
    quantity,
    discount: 0,
  };
}

/**
 * Mirrors the server's pricing (server/src/lib/pricing.ts) so the cashier sees the exact total
 * before checkout: line discounts, the order discount split by value, per-line tax in whole riel,
 * and the total rounded DOWN to the cash rounding step. The server re-prices from the database.
 */
export function cartTotals(lines: CartLine[], orderDiscount: number, roundingStep: number) {
  const prepared = lines.map((l) => {
    const gross = riel(l.unitPriceKhr * l.quantity);
    const discount = Math.min(riel(l.discount), gross);
    return { gross, discount, net: gross - discount, taxRate: l.taxRate };
  });
  const netTotal = prepared.reduce((s, l) => s + l.net, 0);
  const order = Math.min(riel(orderDiscount), netTotal);

  let allocated = 0;
  let discount = 0;
  let tax = 0;
  let total = 0;
  prepared.forEach((line, index) => {
    const share = index === prepared.length - 1 ? order - allocated : netTotal === 0 ? 0 : riel((order * line.net) / netTotal);
    allocated += share;
    const taxable = line.net - share;
    const lineTax = riel(taxable * line.taxRate);
    discount += line.discount + share;
    tax += lineTax;
    total += taxable + lineTax;
  });

  const step = Math.max(1, Math.floor(roundingStep));
  const rounded = Math.floor(total / step) * step;
  const rounding = total - rounded;
  return {
    subtotal: prepared.reduce((s, l) => s + l.gross, 0),
    discount: discount + rounding,
    tax,
    total: rounded,
    rounding,
    items: lines.reduce((s, l) => s + (l.allowsDecimal ? 1 : l.quantity), 0),
  };
}

/** Base units of a product already in the cart (across all its units). */
export const cartBaseQuantity = (lines: CartLine[], productId: string) => lines.filter((l) => l.productId === productId).reduce((s, l) => s + l.quantity * l.conversionToBase, 0);

// ─── Persistence ─────────────────────────────────────────────────────────────

export type SavedCart = { lines: CartLine[]; customer: { id: string; name: string; priceType: PriceType } | null; saleType: PriceType; discount: number };

const CART_KEY = "gms.pos.cart.v2";

export function loadCart(): SavedCart {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (raw) return JSON.parse(raw) as SavedCart;
  } catch {
    // unavailable or corrupt storage
  }
  return { lines: [], customer: null, saleType: "RETAIL", discount: 0 };
}

export function saveCart(cart: SavedCart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    // ignore
  }
}

// ─── Offline queue ───────────────────────────────────────────────────────────
// Sales rung up while the API is unreachable are kept here and sent to /sync/sales later.
// Each carries its own clientTransactionId, so a sale is never recorded twice.

export type QueuedSale = { clientOperationId: string; payload: SaleInput; totalKhr: number; queuedAt: string };

const QUEUE_KEY = "gms.pos.offline-queue";
const DEVICE_KEY = "gms.pos.device";

export function loadQueue(): QueuedSale[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as QueuedSale[];
  } catch {
    return [];
  }
}

export function saveQueue(queue: QueuedSale[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
  }
}

/** A stable id for this till, registered with the server on first sync. */
export function deviceUuid() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
