import type { Prisma } from "@prisma/client";
import type { Category } from "@grocery/shared";
import { prisma } from "../../config/database.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import type { CreateCategoryInput, ListCategoriesQuery, UpdateCategoryInput } from "./categories.schema.js";

const categorySelect = {
  id: true,
  name: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { products: true } },
} satisfies Prisma.CategorySelect;

type CategoryRow = Prisma.CategoryGetPayload<{ select: typeof categorySelect }>;

function toCategory({ _count, createdAt, updatedAt, ...rest }: CategoryRow): Category {
  return {
    ...rest,
    productCount: _count.products,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export async function listCategories(query: ListCategoriesQuery) {
  const where: Prisma.CategoryWhereInput = {
    ...(query.search ? { name: { contains: query.search, mode: "insensitive" } } : {}),
    ...(query.status === "all" ? {} : { isActive: query.status === "active" }),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.category.findMany({ where, select: categorySelect, orderBy: { name: "asc" }, ...toSkipTake(query) }),
    prisma.category.count({ where }),
  ]);

  return { data: rows.map(toCategory), meta: buildPaginationMeta(query, total) };
}

export async function getCategory(id: string) {
  const row = await prisma.category.findUnique({ where: { id }, select: categorySelect });
  if (!row) throw HttpError.notFound("Category not found");
  return toCategory(row);
}

export async function createCategory(input: CreateCategoryInput) {
  const row = await prisma.category.create({ data: input, select: categorySelect });
  return toCategory(row);
}

export async function updateCategory(id: string, input: UpdateCategoryInput) {
  const row = await prisma.category.update({ where: { id }, data: input, select: categorySelect });
  return toCategory(row);
}

/** Categories with products cannot be deleted; deactivate them instead so history stays intact. */
export async function deleteCategory(id: string) {
  const category = await getCategory(id);
  if (category.productCount > 0) {
    throw HttpError.conflict(
      `"${category.name}" has ${category.productCount} product(s). Move them or deactivate the category instead.`,
      "CATEGORY_IN_USE",
    );
  }
  await prisma.category.delete({ where: { id } });
}
