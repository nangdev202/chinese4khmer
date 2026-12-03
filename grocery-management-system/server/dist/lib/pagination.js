import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "@grocery/shared";
import { z } from "zod";
export const paginationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
export function toSkipTake({ page, pageSize }) {
    return { skip: (page - 1) * pageSize, take: pageSize };
}
export function buildPaginationMeta({ page, pageSize }, total) {
    return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
//# sourceMappingURL=pagination.js.map