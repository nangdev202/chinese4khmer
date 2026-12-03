import type {
  ApiResponse,
  OnlineOrder,
  PaginatedResponse,
  Sale,
  ShopCartItem,
  ShopCategory,
  ShopCustomer,
  ShopInfo,
  ShopLoginInput,
  ShopOrderInput,
  ShopProduct,
  ShopProfileInput,
  ShopQuote,
  ShopRegisterInput,
  Statement,
} from "@grocery/shared";
import { api, type QueryParams } from "../../lib/api-client";

const data = <T,>(promise: Promise<ApiResponse<T>>) => promise.then((r) => r.data);

/** The public online shop API. Uses the shopper cookie, never the staff session. */
export const shopApi = {
  info: () => data(api.get<ApiResponse<ShopInfo>>("/shop/info")),
  categories: () => data(api.get<ApiResponse<ShopCategory[]>>("/shop/categories")),
  products: (query: QueryParams) => api.get<PaginatedResponse<ShopProduct>>("/shop/products", query),
  product: (id: string) => data(api.get<ApiResponse<ShopProduct>>(`/shop/products/${id}`)),
  quote: (items: ShopCartItem[]) => data(api.post<ApiResponse<ShopQuote>>("/shop/cart/quote", { items })),

  me: () => data(api.get<ApiResponse<ShopCustomer | null>>("/shop/auth/me")),
  register: (input: ShopRegisterInput) => data(api.post<ApiResponse<ShopCustomer>>("/shop/auth/register", input)),
  login: (input: ShopLoginInput) => data(api.post<ApiResponse<ShopCustomer>>("/shop/auth/login", input)),
  logout: () => api.post<void>("/shop/auth/logout"),

  updateProfile: (input: ShopProfileInput) => data(api.patch<ApiResponse<ShopCustomer>>("/shop/account", input)),
  changePassword: (input: { currentPassword: string; newPassword: string }) => api.post<void>("/shop/account/password", input),
  purchases: (query: QueryParams) => api.get<PaginatedResponse<Sale>>("/shop/account/purchases", query),
  purchase: (id: string) => data(api.get<ApiResponse<Sale>>(`/shop/account/purchases/${id}`)),
  statement: (query: QueryParams) => data(api.get<ApiResponse<Statement>>("/shop/account/statement", query)),

  placeOrder: (input: ShopOrderInput) => data(api.post<ApiResponse<OnlineOrder>>("/shop/orders", input)),
  orders: (query: QueryParams) => api.get<PaginatedResponse<OnlineOrder>>("/shop/orders", query),
  order: (id: string) => data(api.get<ApiResponse<OnlineOrder>>(`/shop/orders/${id}`)),
  cancelOrder: (id: string, reason?: string) => data(api.post<ApiResponse<OnlineOrder>>(`/shop/orders/${id}/cancel`, { reason: reason || undefined })),
};
