import { ArrowUpRight, Flag, Shield, Zap } from 'lucide-react'
import type { Product } from '../../types/store'
import { formatPrice } from '../../utils/formatPrice'
import { originalPrice, saleTag } from '../../utils/sale'
import { ProductArt } from '../ui/ProductArt'
import { FavoriteButton } from './FavoriteButton'
import { useLanguage } from '../../i18n'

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

const badgeIcons = {
  popular: Flag,
  new: Zap,
  trending: ArrowUpRight,
  discount: Shield,
  default: Flag,
} satisfies Record<ProductBadgeColor, typeof Flag>

function BadgeIcon({ color }: { color: ProductBadgeColor }) {
  const Icon = badgeIcons[color]
  return <Icon size={12} className="badge-icon" />
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const { t, categoryLabel, productBadge, productName } = useLanguage()
  const badgeColor = getBadgeColor(product)
  const wasPrice = originalPrice(product)
  const tag = saleTag(product.sale)

  return (
    <div className="product-card-shell">
    <button className={`product-card${product.availability === 'out_of_stock' ? ' is-sold-out' : ''}`} type="button" onClick={() => onSelect(product)}>
      <div className="product-card-art-wrap">
        <ProductArt product={product} />
        {product.badge && (
          <span className={`product-badge product-badge-${badgeColor}`}>
            <BadgeIcon color={badgeColor} />
            {productBadge(product.badge)}
          </span>
        )}
        {tag && wasPrice !== undefined && <span className="product-sale-flag" title={product.sale?.name}>{tag}</span>}
        {product.availability === 'out_of_stock' && <span className="product-stock-flag is-out">{t('soldOut')}</span>}
        {product.availability === 'low_stock' && product.stockLeft !== undefined && (
          <span className="product-stock-flag is-low">{t('onlyLeft', { count: product.stockLeft })}</span>
        )}
        <span className="product-quick">
          {t('viewDetails')} <ArrowUpRight size={14} />
        </span>
      </div>
      <div className="product-card-copy">
        <span className="product-category">{categoryLabel(product.category)}</span>
        <span className="product-name">{productName(product)}</span>
        <span className={`product-price${wasPrice !== undefined ? ' is-sale' : ''}`}>
          {product.priceLabel === 'Free'
            ? t('free')
            : product.priceLabel?.startsWith('From ')
              ? t('from', { price: product.priceLabel.slice(5) })
              : product.priceLabel ?? formatPrice(product.price)}
          {wasPrice !== undefined && <s className="product-price-was">{formatPrice(wasPrice)}</s>}
        </span>
      </div>
    </button>
    <FavoriteButton className="product-card-favorite" product={product} />
    </div>
  )
}
