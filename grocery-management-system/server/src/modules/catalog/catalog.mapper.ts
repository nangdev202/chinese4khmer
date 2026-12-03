import type { Brand, Category, Unit } from "@grocery/shared";
import type { Prisma } from "@prisma/client";

export const categoryInclude = { parent: { select: { categoryName: true } }, _count: { select: { products: true } } } satisfies Prisma.CategoryInclude;
export const brandInclude = { _count: { select: { products: true } } } satisfies Prisma.BrandInclude;
export const unitInclude = { _count: { select: { productUnits: true } } } satisfies Prisma.UnitInclude;

export const toCategory = (row: Prisma.CategoryGetPayload<{ include: typeof categoryInclude }>): Category => ({
  id: row.id.toString(),
  name: row.categoryName,
  description: row.description,
  parentId: row.parentId?.toString() ?? null,
  parentName: row.parent?.categoryName ?? null,
  isActive: row.isActive,
  productCount: row._count.products,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const toBrand = (row: Prisma.BrandGetPayload<{ include: typeof brandInclude }>): Brand => ({
  id: row.id.toString(),
  name: row.brandName,
  isActive: row.isActive,
  productCount: row._count.products,
});

export const toUnit = (row: Prisma.UnitGetPayload<{ include: typeof unitInclude }>): Unit => ({
  id: row.id.toString(),
  name: row.unitName,
  symbol: row.unitSymbol,
  allowsDecimal: row.allowsDecimal,
  productCount: row._count.productUnits,
});
