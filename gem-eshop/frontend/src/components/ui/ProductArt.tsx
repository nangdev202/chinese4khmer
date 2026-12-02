import type { Product } from '../../types/store'
import { ProductIcon } from './ProductIcon'

type ProductArtProps = {
  product: Product
  compact?: boolean
}

export function ProductArt({ product, compact = false }: ProductArtProps) {
  return (
    <div className={`product-art ${product.art} ${compact ? 'product-art-compact' : ''}`}>
      <img className="product-art-image" src={product.image} alt="" loading="lazy" decoding="async" />
      <ProductIcon compact={compact} product={product} />
    </div>
  )
}
