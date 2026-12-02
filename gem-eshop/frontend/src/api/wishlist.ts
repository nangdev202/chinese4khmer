import type { Product } from '../types/store'
import { apiRequest } from './client'

/** /api/wishlist: the signed-in customer's saved products. */
export const wishlistApi = {
  async list() {
    return (await apiRequest<{ products: Product[] }>('/wishlist')).products
  },
  async add(productId: string) {
    await apiRequest(`/wishlist/${encodeURIComponent(productId)}`, { method: 'PUT' })
  },
  async remove(productId: string) {
    await apiRequest(`/wishlist/${encodeURIComponent(productId)}`, { method: 'DELETE' })
  },
}
