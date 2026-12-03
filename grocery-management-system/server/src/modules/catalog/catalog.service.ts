import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { brandInclude, categoryInclude, toBrand, toCategory, toUnit, unitInclude } from "./catalog.mapper.js";
import type { BrandInput, CategoryInput, CategoryListQuery, UnitInput } from "./catalog.schema.js";

/** A foreign-key failure on delete means the record is still referenced. */
function inUse(error: unknown, message: string, code: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") throw HttpError.conflict(message, code);
  throw error;
}

const activeFilter = (status: "active" | "inactive" | "all") => (status === "all" ? undefined : status === "active");

// ─── Categories ──────────────────────────────────────────────────────────────

export async function listCategories(query: CategoryListQuery) {
  const where: Prisma.CategoryWhereInput = { isActive: activeFilter(query.status), categoryName: query.search ? { contains: query.search } : undefined };
  const [rows, total] = await Promise.all([
    prisma.category.findMany({ where, include: categoryInclude, orderBy: { categoryName: "asc" }, ...toSkipTake(query) }),
    prisma.category.count({ where }),
  ]);
  return { data: rows.map(toCategory), meta: buildPaginationMeta(query, total) };
}

/** A category cannot be its own ancestor. */
async function assertNoCycle(id: bigint, parentId: bigint | null | undefined) {
  for (let current = parentId ?? null, depth = 0; current; depth++) {
    if (current === id || depth > 20) throw HttpError.badRequest("A category cannot be inside itself", "INVALID_PARENT");
    current = (await prisma.category.findUnique({ where: { id: current }, select: { parentId: true } }))?.parentId ?? null;
  }
}

export async function createCategory(input: CategoryInput) {
  const row = await prisma.category.create({
    data: { categoryName: input.name, description: input.description ?? null, parentId: input.parentId ?? null, isActive: input.isActive ?? true },
    include: categoryInclude,
  });
  return toCategory(row);
}

export async function updateCategory(id: bigint, input: Partial<CategoryInput>) {
  if (input.parentId !== undefined) await assertNoCycle(id, input.parentId);
  const row = await prisma.category.update({
    where: { id },
    data: { categoryName: input.name, description: input.description, parentId: input.parentId, isActive: input.isActive },
    include: categoryInclude,
  });
  return toCategory(row);
}

export async function deleteCategory(id: bigint) {
  await prisma.category.delete({ where: { id } }).catch((error) => inUse(error, "This category still has products or subcategories. Deactivate it instead.", "CATEGORY_IN_USE"));
}

// ─── Brands ──────────────────────────────────────────────────────────────────

export async function listBrands() {
  const rows = await prisma.brand.findMany({ include: brandInclude, orderBy: { brandName: "asc" } });
  return rows.map(toBrand);
}

export async function createBrand(input: BrandInput) {
  return toBrand(await prisma.brand.create({ data: { brandName: input.name, isActive: input.isActive ?? true }, include: brandInclude }));
}

export async function updateBrand(id: bigint, input: Partial<BrandInput>) {
  return toBrand(await prisma.brand.update({ where: { id }, data: { brandName: input.name, isActive: input.isActive }, include: brandInclude }));
}

export async function deleteBrand(id: bigint) {
  await prisma.brand.delete({ where: { id } }).catch((error) => inUse(error, "Products still use this brand. Deactivate it instead.", "BRAND_IN_USE"));
}

// ─── Units ───────────────────────────────────────────────────────────────────

export async function listUnits() {
  const rows = await prisma.unit.findMany({ include: unitInclude, orderBy: { unitName: "asc" } });
  return rows.map(toUnit);
}

export async function createUnit(input: UnitInput) {
  return toUnit(await prisma.unit.create({ data: { unitName: input.name, unitSymbol: input.symbol, allowsDecimal: input.allowsDecimal ?? false }, include: unitInclude }));
}

export async function updateUnit(id: bigint, input: Partial<UnitInput>) {
  return toUnit(await prisma.unit.update({ where: { id }, data: { unitName: input.name, unitSymbol: input.symbol, allowsDecimal: input.allowsDecimal }, include: unitInclude }));
}

export async function deleteUnit(id: bigint) {
  await prisma.unit.delete({ where: { id } }).catch((error) => inUse(error, "Products use this unit", "UNIT_IN_USE"));
}
