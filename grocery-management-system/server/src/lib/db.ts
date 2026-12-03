import { Prisma, type StockMovementType } from "@prisma/client";
import { HttpError } from "./http-error.js";

export type Tx = Prisma.TransactionClient;
export const Decimal = Prisma.Decimal;
export type DecimalValue = Prisma.Decimal;

export const ZERO = new Prisma.Decimal(0);

export const toNumber = (value: Prisma.Decimal | number | null | undefined) =>
  value == null ? 0 : typeof value === "number" ? value : value.toNumber();

export const roundMoney = (value: Prisma.Decimal) => value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const personName = (person: { firstName: string; lastName: string } | null | undefined) =>
  person ? `${person.firstName} ${person.lastName}`.trim() : null;

const pad = (value: number, size: number) => String(value).padStart(size, "0");

/** Returns the next document number, e.g. `SAL-20261203-0001`. Counters reset daily per prefix. */
export async function nextReference(tx: Tx, prefix: string, date = new Date()) {
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1, 2)}${pad(date.getDate(), 2)}`;
  const key = `${prefix}-${day}`;
  const sequence = await tx.sequence.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${key}-${pad(sequence.value, 4)}`;
}

type StockChange = {
  productId: string;
  /** Signed: positive adds stock, negative removes it. */
  quantity: Prisma.Decimal | number;
  type: StockMovementType;
  referenceType?: string;
  referenceId?: string;
  note?: string | null;
  userId?: string | null;
  /** Reject the change if it would take stock below zero. */
  preventNegative?: boolean;
};

/**
 * The only way stock should change: updates the cached Product.stockQuantity atomically and
 * appends a ledger entry with the resulting balance. Must run inside a transaction.
 */
export async function applyStockChange(tx: Tx, change: StockChange) {
  const quantity = new Prisma.Decimal(change.quantity);
  if (quantity.isZero()) return null;

  if (change.preventNegative && quantity.isNegative()) {
    // Conditional update: only succeeds while enough stock remains, so concurrent sales cannot oversell.
    const result = await tx.product.updateMany({
      where: { id: change.productId, stockQuantity: { gte: quantity.negated() } },
      data: { stockQuantity: { increment: quantity } },
    });
    if (result.count === 0) {
      const product = await tx.product.findUnique({ where: { id: change.productId }, select: { name: true, stockQuantity: true } });
      if (!product) throw HttpError.notFound("Product not found");
      throw HttpError.conflict(
        `Not enough stock for "${product.name}": ${product.stockQuantity.toString()} available, ${quantity.negated().toString()} requested`,
        "INSUFFICIENT_STOCK",
      );
    }
  } else {
    await tx.product.update({ where: { id: change.productId }, data: { stockQuantity: { increment: quantity } } });
  }

  const { stockQuantity } = await tx.product.findUniqueOrThrow({ where: { id: change.productId }, select: { stockQuantity: true } });

  return tx.inventoryMovement.create({
    data: {
      productId: change.productId,
      type: change.type,
      quantity,
      balanceAfter: stockQuantity,
      referenceType: change.referenceType,
      referenceId: change.referenceId,
      note: change.note ?? null,
      userId: change.userId ?? null,
    },
  });
}
