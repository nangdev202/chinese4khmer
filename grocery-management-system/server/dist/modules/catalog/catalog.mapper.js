export const categoryInclude = { parent: { select: { categoryName: true } }, _count: { select: { products: true } } };
export const brandInclude = { _count: { select: { products: true } } };
export const unitInclude = { _count: { select: { productUnits: true } } };
export const toCategory = (row) => ({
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
export const toBrand = (row) => ({
    id: row.id.toString(),
    name: row.brandName,
    isActive: row.isActive,
    productCount: row._count.products,
});
export const toUnit = (row) => ({
    id: row.id.toString(),
    name: row.unitName,
    symbol: row.unitSymbol,
    allowsDecimal: row.allowsDecimal,
    productCount: row._count.productUnits,
});
//# sourceMappingURL=catalog.mapper.js.map