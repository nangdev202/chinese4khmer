import type { ApiResponse, Category, CategoryInput, PaginatedResponse } from "@grocery/shared";
import { api } from "../../lib/api-client";

export type CategoryFilters = {
  search?: string;
  status?: "active" | "inactive" | "all";
  page?: number;
  pageSize?: number;
};

export const categoriesApi = {
  list: (filters: CategoryFilters, signal?: AbortSignal) =>
    api.get<PaginatedResponse<Category>>("/categories", filters, { signal }),
  create: (input: CategoryInput) => api.post<ApiResponse<Category>>("/categories", input).then((r) => r.data),
  update: (id: string, input: Partial<CategoryInput>) =>
    api.patch<ApiResponse<Category>>(`/categories/${encodeURIComponent(id)}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/categories/${encodeURIComponent(id)}`),
};
