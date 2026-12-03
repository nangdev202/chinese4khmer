import { Prisma } from "@prisma/client";

/**
 * Prices a sale in KHR. Pure, so it is unit-tested and mirrored by the POS for display.
 * 1. gross = unit price x quantity; net = gross - line discount
 * 2. The order discount is split across lines in proportion to net value (last line takes the remainder)
 * 3. Tax is per line on the discounted value, rounded to whole riel
 * 4. The total is rounded DOWN to the cash rounding step (e.g. 100 riel); the difference is
 *    added to the last line's discount, so rounding always favours the customer.
 */

const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);
const riel = (value: Prisma.Decimal) => value.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);

export type PricingLine = { unitPriceKhr: Prisma.Decimal.Value; quantity: Prisma.Decimal.Value; discount?: Prisma.Decimal.Value; taxRate?: Prisma.Decimal.Value };

export type PricedLine = { gross: Prisma.Decimal; discount: Prisma.Decimal; tax: Prisma.Decimal; lineTotal: Prisma.Decimal };

export class PricingError extends Error {}

export function priceSale(lines: PricingLine[], orderDiscount: Prisma.Decimal.Value = 0, roundingStep = 1) {
  if (lines.length === 0) throw new PricingError("A sale needs at least one item");
  const prepared = lines.map((line) => {
    const gross = riel(D(line.unitPriceKhr).mul(line.quantity));
    const discount = riel(D(line.discount ?? 0));
    if (discount.gt(gross)) throw new PricingError("A line discount is larger than the line");
    return { gross, discount, net: gross.sub(discount), taxRate: D(line.taxRate ?? 0) };
  });

  const netTotal = prepared.reduce((sum, line) => sum.add(line.net), D(0));
  const order = riel(D(orderDiscount));
  if (order.gt(netTotal)) throw new PricingError("The discount is larger than the sale");

  let allocated = D(0);
  const priced: PricedLine[] = prepared.map((line, index) => {
    const isLast = index === prepared.length - 1;
    const share = isLast ? order.sub(allocated) : netTotal.isZero() ? D(0) : riel(order.mul(line.net).div(netTotal));
    allocated = allocated.add(share);
    const taxable = line.net.sub(share);
    const tax = riel(taxable.mul(line.taxRate));
    return { gross: line.gross, discount: line.discount.add(share), tax, lineTotal: taxable.add(tax) };
  });

  const beforeRounding = priced.reduce((sum, line) => sum.add(line.lineTotal), D(0));
  const step = Math.max(1, Math.floor(roundingStep));
  const total = beforeRounding.div(step).toDecimalPlaces(0, Prisma.Decimal.ROUND_DOWN).mul(step);
  const rounding = beforeRounding.sub(total);
  if (rounding.gt(0)) {
    // Take the rounding from the last line that can absorb it.
    for (let i = priced.length - 1; i >= 0 && rounding.gt(0); i--) {
      if (priced[i]!.lineTotal.gte(rounding)) {
        priced[i] = { ...priced[i]!, discount: priced[i]!.discount.add(rounding), lineTotal: priced[i]!.lineTotal.sub(rounding) };
        break;
      }
    }
  }

  const sum = (pick: (line: PricedLine) => Prisma.Decimal) => priced.reduce((acc, line) => acc.add(pick(line)), D(0));
  return {
    lines: priced,
    subtotal: sum((l) => l.gross),
    discount: sum((l) => l.discount),
    tax: sum((l) => l.tax),
    total: sum((l) => l.lineTotal),
    rounding,
  };
}

/** A price in its own currency converted to KHR and rounded to whole riel. */
export const priceInKhr = (amount: Prisma.Decimal.Value, rateToKhr: Prisma.Decimal.Value) => riel(D(amount).mul(rateToKhr));
