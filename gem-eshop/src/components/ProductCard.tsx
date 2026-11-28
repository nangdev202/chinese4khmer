import { ArrowUpRight } from 'lucide-react'
import type { Product } from '../types/store'
import { formatPrice } from '../utils/formatPrice'
import { ProductArt } from './ProductArt'
import { useLanguage } from '../useLanguage'

type ProductCardProps = {
  product: Product
  onSelect: (product: Product) => void
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const { t, categoryLabel, productBadge, productName } = useLanguage()
  return (
    <button className="product-card" type="button" onClick={() => onSelect(product)}>
      <div className="product-card-art-wrap">
        <ProductArt product={product} />
        {product.badge && <span className="product-badge">{productBadge(product.badge)}</span>}
        <span className="product-quick">
          {t('viewDetails')} <ArrowUpRight size={14} />
        </span>
      </div>
      <div className="product-card-copy">
        <span className="product-category">{categoryLabel(product.category)}</span>
        <span className="product-name">{productName(product)}</span>
        <span className="product-price">
          {product.priceLabel?.startsWith('From ')
            ? t('from', { price: product.priceLabel.slice(5) })
            : product.priceLabel ?? formatPrice(product.price)}
        </span>
      </div>
    </button>
  )
}
