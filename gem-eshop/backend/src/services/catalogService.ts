import { catalogRepository } from '../repositories/catalogRepository.js'
import { findCatalogProduct } from '../data/catalog.js'
import { withSalePrices } from './promotionService.js'

type CatalogFilter = {
  category?: string
  q?: string
}

export const catalogService = {
  /** Storefront products with live sale prices applied. */
  async list({ category, q }: CatalogFilter = {}) {
    const products = await catalogRepository.list(category, q?.trim())
    return withSalePrices(products.map((product) => {
      const options = findCatalogProduct(product.id)?.options
      return options ? { ...product, options } : product
    }))
  },

  async get(productId: string) {
    const product = await this.getBase(productId)
    return product ? (await withSalePrices([product]))[0] : undefined
  },

  /** List prices without promotions (orders price items through promotionService.quote). */
  getBase(productId: string) {
    return catalogRepository.findById(productId).then((product) => {
      const options = findCatalogProduct(productId)?.options
      return product && options ? { ...product, options } : product
    })
  },
}
