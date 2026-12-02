import type { Product, ProductSale } from '../types/store'
import { formatPrice } from './formatPrice'

/** "-20%" or "-$1.00" for a product on sale. */
export function saleTag(sale?: ProductSale) {
  if (!sale) return undefined
  return sale.type === 'percentage' ? `-${sale.value}%` : `-${formatPrice(sale.value)}`
}

/** Price before the sale for the product or one of its options, when it differs. */
export function originalPrice(product: Product, optionId?: string) {
  const option = optionId ? product.options?.find((item) => item.id === optionId) : undefined
  const before = option ? option.compareAtPrice : product.compareAtPrice
  const now = option ? option.price : product.price
  return before !== undefined && before > now ? before : undefined
}
