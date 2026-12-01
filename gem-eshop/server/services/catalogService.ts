import { catalogRepository } from '../repositories/catalogRepository.js'
import { findCatalogProduct } from '../../shared/catalog.js'

type CatalogFilter = {
  category?: string
  q?: string
}

export const catalogService = {
  async list({ category, q }: CatalogFilter = {}) {
    const products = await catalogRepository.list(category, q?.trim())
    return products.map((product) => {
      const options = findCatalogProduct(product.id)?.options
      return options ? { ...product, options } : product
    })
  },

  get(productId: string) {
    return catalogRepository.findById(productId).then((product) => {
      const options = findCatalogProduct(productId)?.options
      return product && options ? { ...product, options } : product
    })
  },
}
