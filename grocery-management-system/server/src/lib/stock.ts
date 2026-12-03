import { Prisma, type MovementType } from "@prisma/client";
import { D, round4, storeContext, ZERO, type Tx } from "./db.js";
import { HttpError } from "./http-error.js";
import { todayIn } from "./time.js";

/** Today in the store's time zone as a DATE, to compare with expiry dates. */
async function storeToday(tx: Tx) {
  const { timezone } = await storeContext(tx);
  return new Date(todayIn(timezone));
}

/**
 * The only code that changes stock. Every call runs inside the posting transaction and:
 * - locks the inventory_stocks row (SELECT ... FOR UPDATE), so concurrent tills serialize per product;
 * - keeps stock_batches in step with on-hand quantity (all incoming stock lands in a batch);
 * - picks outgoing batches FEFO: earliest expiry first, then oldest receipt;
 * - maintains the weighted average cost and appends inventory_movements with the running balance.
 * Quantities are in the product's base unit.
 */

type Reference = { referenceType: string; referenceId: bigint; userId: bigint; notes?: string | null; at?: Date };

type LockedStock = { id: bigint; quantity: Prisma.Decimal; averageCost: Prisma.Decimal };

async function lockStock(tx: Tx, warehouseId: bigint, productId: bigint): Promise<LockedStock> {
  await tx.$executeRaw`INSERT IGNORE INTO inventory_stocks (warehouse_id, product_id, quantity_on_hand_base, quantity_reserved_base, average_cost_khr, updated_at)
    VALUES (${warehouseId}, ${productId}, 0, 0, 0, NOW(3))`;
  const rows = await tx.$queryRaw<{ id: bigint; qty: Prisma.Decimal; avg: Prisma.Decimal }[]>`
    SELECT id, quantity_on_hand_base AS qty, average_cost_khr AS avg FROM inventory_stocks
    WHERE warehouse_id = ${warehouseId} AND product_id = ${productId} FOR UPDATE`;
  const row = rows[0]!;
  return { id: row.id, quantity: D(row.qty), averageCost: D(row.avg) };
}

async function productName(tx: Tx, productId: bigint) {
  const product = await tx.product.findUnique({ where: { id: productId }, select: { productName: true } });
  return product?.productName ?? "this product";
}

export type StockIn = Reference & {
  warehouseId: bigint;
  productId: bigint;
  quantity: Prisma.Decimal;
  unitCostKhr: Prisma.Decimal;
  type: Extract<MovementType, "OPENING" | "PURCHASE_IN" | "SALE_RETURN_IN" | "ADJUSTMENT_IN" | "TRANSFER_IN">;
  /** Put stock back into an existing batch (returns) instead of creating one. */
  batchId?: bigint | null;
  batch?: { batchNo?: string | null; expiryDate?: Date | null; goodsReceiptItemId?: bigint | null };
  idempotencyKey?: string;
};

export async function addStock(tx: Tx, input: StockIn) {
  if (input.quantity.lte(0)) throw new Error("addStock needs a positive quantity");
  const at = input.at ?? new Date();
  const stock = await lockStock(tx, input.warehouseId, input.productId);

  // Stock sold while negative was never in a batch; incoming stock covers that backlog first,
  // so batches always add up to what is really on the shelf.
  const backlog = stock.quantity.lt(0) ? Prisma.Decimal.min(stock.quantity.negated(), input.quantity) : new Prisma.Decimal(0);
  const intoBatch = input.quantity.sub(backlog);

  let batchId = input.batchId ?? null;
  if (batchId) {
    // Returning to the batch it came from; the CHECK keeps remaining <= received.
    // A depleted batch becomes active again; expired or quarantined batches keep their status.
    if (intoBatch.gt(0)) {
      const { batchStatus } = await tx.stockBatch.findUniqueOrThrow({ where: { id: batchId }, select: { batchStatus: true } });
      await tx.stockBatch.update({ where: { id: batchId }, data: { quantityRemainingBase: { increment: intoBatch }, batchStatus: batchStatus === "DEPLETED" ? "ACTIVE" : undefined } });
    }
  } else {
    const batch = await tx.stockBatch.create({
      data: {
        warehouseId: input.warehouseId,
        productId: input.productId,
        goodsReceiptItemId: input.batch?.goodsReceiptItemId ?? null,
        batchNo: input.batch?.batchNo ?? null,
        expiryDate: input.batch?.expiryDate ?? null,
        receivedAt: at,
        quantityReceivedBase: input.quantity,
        quantityRemainingBase: intoBatch,
        unitCostKhr: round4(input.unitCostKhr),
        batchStatus: intoBatch.gt(0) ? "ACTIVE" : "DEPLETED",
      },
    });
    batchId = batch.id;
  }

  // Weighted average over stock on hand; negative stock resets to the incoming cost.
  const newQuantity = stock.quantity.add(input.quantity);
  const averageCost =
    stock.quantity.lte(0) || newQuantity.lte(0)
      ? input.unitCostKhr
      : stock.quantity.mul(stock.averageCost).add(input.quantity.mul(input.unitCostKhr)).div(newQuantity);

  await tx.inventoryStock.update({ where: { id: stock.id }, data: { quantityOnHandBase: newQuantity, averageCostKhr: round4(averageCost) } });
  await tx.inventoryMovement.create({
    data: {
      warehouseId: input.warehouseId,
      productId: input.productId,
      batchId,
      movementType: input.type,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      quantityDeltaBase: input.quantity,
      balanceAfterBase: newQuantity,
      unitCostKhr: round4(input.unitCostKhr),
      movementAt: at,
      createdBy: input.userId,
      idempotencyKey: input.idempotencyKey,
      notes: input.notes ?? null,
    },
  });
  return { batchId, balance: newQuantity };
}

export type StockOut = Reference & {
  warehouseId: bigint;
  productId: bigint;
  quantity: Prisma.Decimal;
  type: Extract<MovementType, "SALE_OUT" | "PURCHASE_RETURN_OUT" | "DAMAGE_OUT" | "EXPIRED_OUT" | "ADJUSTMENT_OUT" | "TRANSFER_OUT">;
  /** Take from this batch only. */
  batchId?: bigint | null;
  /** Let stock go below zero (product setting, or offline sales that already happened). */
  allowNegative?: boolean;
  /** Skip expired batches (sales). Defaults to true for SALE_OUT. */
  excludeExpired?: boolean;
};

export type Allocation = { batchId: bigint | null; quantity: Prisma.Decimal; unitCostKhr: Prisma.Decimal };

export async function removeStock(tx: Tx, input: StockOut) {
  if (input.quantity.lte(0)) throw new Error("removeStock needs a positive quantity");
  const at = input.at ?? new Date();
  const stock = await lockStock(tx, input.warehouseId, input.productId);
  const excludeExpired = input.excludeExpired ?? input.type === "SALE_OUT";
  const today = await storeToday(tx);

  const batches = await tx.$queryRaw<{ id: bigint; remaining: Prisma.Decimal; cost: Prisma.Decimal; expiry: Date | null }[]>`
    SELECT id, quantity_remaining_base AS remaining, unit_cost_khr AS cost, expiry_date AS expiry
    FROM stock_batches
    WHERE warehouse_id = ${input.warehouseId} AND product_id = ${input.productId}
      AND quantity_remaining_base > 0
      ${input.batchId ? Prisma.sql`AND id = ${input.batchId}` : Prisma.sql`AND batch_status IN ('ACTIVE', 'EXPIRED')`}
    ORDER BY expiry_date IS NULL, expiry_date, received_at, id
    FOR UPDATE`;

  const usable = batches.filter((batch) => !excludeExpired || !batch.expiry || batch.expiry >= today);
  const available = usable.reduce((sum, batch) => sum.add(batch.remaining), ZERO);

  if (available.lt(input.quantity) && !input.allowNegative) {
    const name = await productName(tx, input.productId);
    const expired = batches.length - usable.length;
    const sellable = available.toDecimalPlaces(3).toString();
    throw HttpError.conflict(
      input.batchId
        ? `That batch of "${name}" only has ${sellable} left`
        : `Not enough stock for "${name}": ${sellable} available, ${input.quantity.toDecimalPlaces(3).toString()} requested${expired ? " (expired batches are excluded)" : ""}`,
      "INSUFFICIENT_STOCK",
    );
  }

  const allocations: Allocation[] = [];
  let remaining = input.quantity;
  for (const batch of usable) {
    if (remaining.lte(0)) break;
    const take = minDecimal(D(batch.remaining), remaining);
    const left = D(batch.remaining).sub(take);
    await tx.stockBatch.update({ where: { id: batch.id }, data: { quantityRemainingBase: left, batchStatus: left.isZero() ? "DEPLETED" : undefined } });
    allocations.push({ batchId: batch.id, quantity: take, unitCostKhr: D(batch.cost) });
    remaining = remaining.sub(take);
  }
  if (remaining.gt(0) && input.allowNegative) {
    // Allowed to oversell (offline sale, or the product permits it): the goods physically left,
    // so take them from expired batches before recording unbatched (negative) stock.
    for (const batch of batches.filter((b) => !usable.includes(b))) {
      if (remaining.lte(0)) break;
      const take = minDecimal(D(batch.remaining), remaining);
      const left = D(batch.remaining).sub(take);
      await tx.stockBatch.update({ where: { id: batch.id }, data: { quantityRemainingBase: left, batchStatus: left.isZero() ? "DEPLETED" : "EXPIRED" } });
      allocations.push({ batchId: batch.id, quantity: take, unitCostKhr: D(batch.cost) });
      remaining = remaining.sub(take);
    }
  }
  if (remaining.gt(0)) allocations.push({ batchId: null, quantity: remaining, unitCostKhr: stock.averageCost });

  let balance = stock.quantity;
  for (const allocation of allocations) {
    balance = balance.sub(allocation.quantity);
    await tx.inventoryMovement.create({
      data: {
        warehouseId: input.warehouseId,
        productId: input.productId,
        batchId: allocation.batchId,
        movementType: input.type,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        quantityDeltaBase: allocation.quantity.negated(),
        balanceAfterBase: balance,
        unitCostKhr: round4(allocation.unitCostKhr),
        movementAt: at,
        createdBy: input.userId,
        notes: input.notes ?? null,
      },
    });
  }
  await tx.inventoryStock.update({ where: { id: stock.id }, data: { quantityOnHandBase: balance, averageCostKhr: balance.lte(0) ? stock.averageCost : undefined } });

  const costKhr = allocations.reduce((sum, a) => sum.add(a.quantity.mul(a.unitCostKhr)), ZERO);
  return { allocations, costKhr, balance };
}

const minDecimal = (a: Prisma.Decimal, b: Prisma.Decimal) => (a.lt(b) ? a : b);

/** Batches past their expiry date that still hold stock, for write-off. */
export async function expiredBatches(tx: Tx, warehouseId: bigint) {
  return tx.stockBatch.findMany({
    where: { warehouseId, batchStatus: { in: ["ACTIVE", "EXPIRED", "QUARANTINED"] }, expiryDate: { lt: await storeToday(tx) }, quantityRemainingBase: { gt: 0 } },
  });
}

/** Marks batches past their expiry date as EXPIRED (they stay countable stock until written off). */
export async function markExpiredBatches(tx: Tx) {
  const result = await tx.stockBatch.updateMany({
    where: { batchStatus: "ACTIVE", expiryDate: { lt: await storeToday(tx) }, quantityRemainingBase: { gt: 0 } },
    data: { batchStatus: "EXPIRED" },
  });
  return result.count;
}
