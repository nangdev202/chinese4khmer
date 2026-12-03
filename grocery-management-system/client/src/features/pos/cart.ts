import type { Product } from "@grocery/shared";

export type CartLine = {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  allowsDecimal: boolean;
  unitPrice: number;
  taxRate: number;
  stock: number;
  quantity: number;
  discount: number;
};

export const lineFromProduct = (p: Product, quantity = 1): CartLine => ({
  productId: p.id,
  name: p.name,
  sku: p.sku,
  unit: p.unit.shortName,
  allowsDecimal: p.unit.allowsDecimal,
  unitPrice: p.salePrice,
  taxRate: p.taxRate,
  stock: p.stockQuantity,
  quantity,
  discount: 0,
});

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Mirrors the server's pricing so the cashier sees accurate totals before checkout.
 * The server recalculates from database prices; its numbers are what get recorded.
 */
export function cartTotals(lines: CartLine[], orderDiscount: number) {
  const gross = lines.map((l) => round2(l.quantity * l.unitPrice));
  const subtotal = round2(gross.reduce((s, g) => s + g, 0));
  const nets = lines.map((l, i) => gross[i]! - Math.min(l.discount, gross[i]!));
  const netTotal = nets.reduce((s, n) => s + n, 0);
  const discountCap = Math.min(orderDiscount, netTotal);

  let remaining = discountCap;
  let discount = 0;
  let tax = 0;
  lines.forEach((line, i) => {
    const share = i === lines.length - 1 ? remaining : netTotal === 0 ? 0 : round2((discountCap * nets[i]!) / netTotal);
    remaining = round2(remaining - share);
    const lineDiscount = round2(Math.min(line.discount, gross[i]!) + share);
    discount += lineDiscount;
    tax += round2((gross[i]! - lineDiscount) * line.taxRate);
  });

  discount = round2(discount);
  tax = round2(tax);
  return { subtotal, discount, tax, total: round2(subtotal - discount + tax), items: lines.reduce((s, l) => s + (l.allowsDecimal ? 1 : l.quantity), 0) };
}

const STORAGE_KEY = "gms.pos.cart";

export function loadCart(): { lines: CartLine[]; customerId: string | null; customerName: string | null; discount: number } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore unavailable or corrupt storage
  }
  return { lines: [], customerId: null, customerName: null, discount: 0 };
}

export function saveCart(cart: ReturnType<typeof loadCart>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // ignore
  }
}
