import { HttpError } from '../errors/httpError.js'
import { wishlistRepository } from '../repositories/wishlistRepository.js'
import { catalogService } from './catalogService.js'

export const wishlistService = {
  async list(userId: string) {
    const productIds = await wishlistRepository.getUserWishlist(parseInt(userId))
    const products = await Promise.all(
      productIds.map(({ productId }) => catalogService.get(productId)),
    )
    return products.filter((product) => product !== undefined)
  },

  async add(userId: string, productId: string) {
    const product = await catalogService.get(productId)
    if (!product) throw new HttpError(404, 'Product not found')
    await wishlistRepository.addProduct(parseInt(userId), productId, product.name)
    return this.list(userId)
  },

  async remove(userId: string, productId: string) {
    await wishlistRepository.removeProduct(parseInt(userId), productId)
  },
}
