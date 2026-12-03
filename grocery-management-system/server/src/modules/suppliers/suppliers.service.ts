import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { D, nextCode, runInTransaction } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { toSupplier, type SupplierBalance } from "./suppliers.mapper.js";
import type { SupplierInput, SupplierListQuery } from "./suppliers.schema.js";

/** What the store owes each supplier on its orders: received goods - returns - payments (excludes the opening balance). */
export async function supplierBalances(ids?: bigint[]) {
  const filter = ids ? (ids.length ? Prisma.sql`AND po.supplier_id IN (${Prisma.join(ids)})` : Prisma.sql`AND 1 = 0`) : Prisma.empty;
  const rows = await prisma.$queryRaw<{ id: bigint; balance: Prisma.Decimal; orders: bigint }[]>`
    SELECT po.supplier_id AS id, COUNT(*) AS orders,
      SUM(CASE WHEN po.status = 'RECEIVED' THEN po.total_khr ELSE COALESCE(r.v, 0) END - COALESCE(pr.v, 0) - po.paid_amount_khr) AS balance
    FROM purchase_orders po
    LEFT JOIN (SELECT gr.purchase_order_id AS id, SUM(gri.quantity_base * gri.unit_cost_khr) AS v FROM goods_receipts gr
               JOIN goods_receipt_items gri ON gri.goods_receipt_id = gr.id WHERE gr.status = 'POSTED' GROUP BY gr.purchase_order_id) r ON r.id = po.id
    LEFT JOIN (SELECT purchase_order_id AS id, SUM(total_khr) AS v FROM purchase_returns WHERE status = 'POSTED' GROUP BY purchase_order_id) pr ON pr.id = po.id
    WHERE po.status <> 'CANCELLED' ${filter}
    GROUP BY po.supplier_id`;
  return new Map<bigint, SupplierBalance>(rows.map((row) => [row.id, { balance: D(row.balance ?? 0), orders: Number(row.orders) }]));
}

async function withBalances(rows: Prisma.SupplierGetPayload<object>[]) {
  const balances = await supplierBalances(rows.map((r) => r.id));
  return rows.map((row) => toSupplier(row, balances.get(row.id)));
}

const one = async (row: Prisma.SupplierGetPayload<object>) => (await withBalances([row]))[0]!;

export async function listSuppliers(query: SupplierListQuery) {
  const where: Prisma.SupplierWhereInput = {
    isActive: query.active,
    OR: query.search ? [{ supplierName: { contains: query.search } }, { supplierCode: { contains: query.search } }, { contactPerson: { contains: query.search } }, { phone: { contains: query.search } }] : undefined,
  };
  const [rows, total] = await Promise.all([prisma.supplier.findMany({ where, orderBy: { supplierName: "asc" }, ...toSkipTake(query) }), prisma.supplier.count({ where })]);
  return { data: await withBalances(rows), meta: buildPaginationMeta(query, total) };
}

export async function getSupplier(supplierId: bigint) {
  const row = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!row) throw HttpError.notFound("Supplier not found");
  return one(row);
}

export async function createSupplier(input: SupplierInput) {
  const row = await runInTransaction(async (tx) =>
    tx.supplier.create({
      data: {
        supplierCode: input.code || (await nextCode(tx, "SUP")),
        supplierName: input.name,
        contactPerson: input.contactPerson ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        address: input.address ?? null,
        openingBalanceKhr: D(input.openingBalanceKhr),
        isActive: input.isActive ?? true,
      },
    }),
  );
  return one(row);
}

export async function updateSupplier(supplierId: bigint, input: Partial<SupplierInput>) {
  const row = await prisma.supplier.update({
    where: { id: supplierId },
    data: {
      supplierCode: input.code || undefined,
      supplierName: input.name,
      contactPerson: input.contactPerson,
      phone: input.phone,
      email: input.email,
      address: input.address,
      openingBalanceKhr: input.openingBalanceKhr === undefined ? undefined : D(input.openingBalanceKhr),
      isActive: input.isActive,
    },
  });
  return one(row);
}

export async function deleteSupplier(supplierId: bigint) {
  if ((await prisma.purchaseOrder.count({ where: { supplierId } })) > 0) throw HttpError.conflict("This supplier has purchase orders. Deactivate it instead.", "SUPPLIER_IN_USE");
  await prisma.supplier.delete({ where: { id: supplierId } });
}
