import { History, X } from 'lucide-react'
import { clearRecentlyViewed, useRecentlyViewed } from '../../hooks/useRecentlyViewed'
import { useLanguage } from '../../i18n'
import type { Product } from '../../types/store'
import { formatPrice } from '../../utils/formatPrice'
import { ProductArt } from '../ui/ProductArt'

/** Strip of products this browser opened recently. Hidden until there is something to show. */
export function RecentlyViewedSection({ onSelect, excludeId, className = '' }: {
  onSelect: (product: Product) => void
  /** The product on screen right now (left out of the list). */
  excludeId?: string
  className?: string
}) {
  const { t, productName, categoryLabel } = useLanguage()
  const products = useRecentlyViewed().filter((product) => product.id !== excludeId)
  if (!products.length) return null
  return (
    <section className={`recently-viewed page-width ${className}`} aria-labelledby="recently-viewed-title">
      <div className="recently-viewed-head">
        <h2 id="recently-viewed-title"><History size={17} aria-hidden="true" /> {t('recentlyViewed')}</h2>
        <button className="recently-viewed-clear" onClick={clearRecentlyViewed} type="button">
          {t('clearHistory')} <X size={13} aria-hidden="true" />
        </button>
      </div>
      <ul className="recently-viewed-list">
        {products.map((product) => (
          <li key={product.id}>
            <button onClick={() => onSelect(product)} type="button">
              <ProductArt compact product={product} />
              <span>
                <b>{productName(product)}</b>
                <small>{categoryLabel(product.category)}</small>
                <strong>{product.priceLabel === 'Free' ? t('free') : formatPrice(product.price)}</strong>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
