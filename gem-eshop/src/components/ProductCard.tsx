import { ArrowUpRight, Flag, Shield, Zap } from 'lucide-react'
import type { Product } from '../types/store'
import { formatPrice } from '../utils/formatPrice'
import { ProductArt } from './ProductArt'
import { useLanguage } from '../useLanguage'

type ProductCardProps = {
  product: Product
  onSelect: (product: Product) => void
}

type ProductBadgeColor = 'popular' | 'new' | 'trending' | 'discount' | 'default'

function getBadgeColor(product: Product): ProductBadgeColor {
  if (product.badge?.toLowerCase() === 'popular') return 'popular'
  if (product.badge?.toLowerCase() === 'new') return 'new'
  if (product.badge?.toLowerCase() === 'trending') return 'trending'
  if (product.badge?.toLowerCase()?.includes('discount')) return 'discount'
  return 'default'
}

function getBadgeIcon(color: ProductBadgeColor) {
  switch (color) {
    case 'popular': return Flag
    case 'new': return Zap
    case 'trending': return ArrowUpRight
    case 'discount': return Shield
    default: return Flag
  }
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const { t, categoryLabel, productBadge, productName } = useLanguage()
  const badgeColor = getBadgeColor(product)
  const BadgeIcon = getBadgeIcon(badgeColor)

  return (
    <button className="product-card" type="button" onClick={() => onSelect(product)}>
      <div className="product-card-art-wrap">
        <ProductArt product={product} />
        {product.badge && (
          <span className="product-badge {badgeColor}">
            <BadgeIcon size={12} className="badge-icon" />
            {productBadge(product.badge)}
          </span>
        )}
        <span className="product-quick">
          {t('viewDetails')} <ArrowUpRight size={14} />
        </span>
      </div>
      <div className="product-card-copy">
        <span className="product-category">{categoryLabel(product.category)}</span>
        <span className="product-name">{productName(product)}</span>
        <span className="product-price">
          {product.priceLabel === 'Free'
            ? t('free')
            : product.priceLabel?.startsWith('From ')
              ? t('from', { price: product.priceLabel.slice(5) })
              : product.priceLabel ?? formatPrice(product.price)}
        </span>
      </div>
    </button>
  )
}
