import type { Product } from '../types/store'
import { apiRequest } from './client'

/** /api/products: public catalog. */
export const catalogApi = {
  async listProducts() {
    return (await apiRequest<{ products: Product[] }>('/products')).products
  },
  async getProduct(productId: string) {
    return (await apiRequest<{ product: Product }>(`/products/${encodeURIComponent(productId)}`)).product
  },
}
