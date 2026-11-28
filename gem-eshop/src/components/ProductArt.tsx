import type { Product } from '../types/store'
import { useLanguage } from '../useLanguage'
import { ProductIcon } from './ProductIcon'

type ProductArtProps = {
  product: Product
  compact?: boolean
}

export function ProductArt({ product, compact = false }: ProductArtProps) {
  const { categoryLabel } = useLanguage()
  return (
    <div className={`product-art ${product.art} ${compact ? 'product-art-compact' : ''}`}>
      <ProductIcon compact={compact} product={product} />
      <span className="art-orbit art-orbit-one" />
      <span className="art-orbit art-orbit-two" />
      <span className="art-spark art-spark-one">✦</span>
      <span className="art-spark art-spark-two">✧</span>
      {!compact && (
        <span className="art-caption">
          {categoryLabel(product.category)}
        </span>
      )}
    </div>
  )
}
