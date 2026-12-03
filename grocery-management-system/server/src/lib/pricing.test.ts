import { describe, expect, it } from "vitest";
import { priceInKhr, priceSale, PricingError } from "./pricing.js";

const n = (value: { toNumber(): number }) => value.toNumber();

describe("priceSale", () => {
  it("prices simple lines with tax", () => {
    const result = priceSale([
      { unitPriceKhr: 2500, quantity: 2, taxRate: 0.1 },
      { unitPriceKhr: 1000, quantity: 3 },
    ]);
    expect(n(result.subtotal)).toBe(8000);
    expect(n(result.tax)).toBe(500);
    expect(n(result.total)).toBe(8500);
    expect(result.lines.map((l) => n(l.lineTotal))).toEqual([5500, 3000]);
  });

  it("splits the order discount by line value; the last line takes the remainder", () => {
    const result = priceSale(
      [
        { unitPriceKhr: 3000, quantity: 1 },
        { unitPriceKhr: 1000, quantity: 1 },
        { unitPriceKhr: 1000, quantity: 1 },
      ],
      1000,
    );
    expect(result.lines.map((l) => n(l.discount))).toEqual([600, 200, 200]);
    expect(n(result.discount)).toBe(1000);
    expect(n(result.total)).toBe(4000);
  });

  it("applies tax after discounts", () => {
    const result = priceSale([{ unitPriceKhr: 10000, quantity: 1, discount: 1000, taxRate: 0.1 }], 1000);
    expect(n(result.tax)).toBe(800);
    expect(n(result.total)).toBe(8800);
  });

  it("rounds the total down to the cash step, in the customer's favour", () => {
    const result = priceSale([{ unitPriceKhr: 4150, quantity: 1 }], 0, 100);
    expect(n(result.total)).toBe(4100);
    expect(n(result.rounding)).toBe(50);
    expect(n(result.discount)).toBe(50);
    // Totals stay consistent: subtotal - discount + tax = total.
    expect(n(result.subtotal) - n(result.discount) + n(result.tax)).toBe(n(result.total));
  });

  it("rejects discounts larger than the sale", () => {
    expect(() => priceSale([{ unitPriceKhr: 1000, quantity: 1 }], 2000)).toThrow(PricingError);
    expect(() => priceSale([{ unitPriceKhr: 1000, quantity: 1, discount: 1500 }])).toThrow(PricingError);
    expect(() => priceSale([])).toThrow(PricingError);
  });

  it("handles fractional quantities of weighed goods", () => {
    const result = priceSale([{ unitPriceKhr: 12000, quantity: 0.375 }]);
    expect(n(result.total)).toBe(4500);
  });
});

describe("priceInKhr", () => {
  it("converts USD prices at the exchange rate to whole riel", () => {
    expect(n(priceInKhr(1.25, 4100))).toBe(5125);
    expect(n(priceInKhr(0.99, 4105.5))).toBe(4064);
  });
});
