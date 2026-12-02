import { useMemo, useState } from 'react'
import { ArrowRight, ArrowUpRight, Crown, Flame, Zap } from 'lucide-react'
import type { Category, Product } from '../../types/store'
import { useLanguage } from '../../i18n'
import { ProductIcon } from '../ui/ProductIcon'
import { formatPrice } from '../../utils/formatPrice'

type PopularProductsSectionProps = {
  products: Product[]
  onProductSelect: (product: Product) => void
  onCategorySelect: (category: Category | 'All') => void
}

const LIMIT = 10
/** Never show fewer products than this; tops up with other in-stock products of the same tab. */
const MIN_ITEMS = 4
/** The ticker loops seamlessly only when one group is wider than the screen, so short lists repeat. */
const MIN_TICKER_ITEMS = 8

/**
 * Popularity order: real best sellers first (salesRank from paid orders, last 60 days), then
 * products the store marked "Popular", then, only to avoid a near-empty row, other products.
 * Sold-out products are left out.
 */
function popularFirst(products: Product[], category: Category | 'All') {
  const pool = products.filter((product) =>
    product.availability !== 'out_of_stock' && (category === 'All' || product.category === category))
  const ranked = pool.filter((product) => product.salesRank).sort((a, b) => a.salesRank! - b.salesRank!)
  const marked = pool.filter((product) => !product.salesRank && product.badge === 'Popular')
  const list = [...ranked, ...marked]
  if (list.length < MIN_ITEMS) {
    const taken = new Set(list.map((product) => product.id))
    // Prefer top-ups as filler on "All": they are the store's core product.
    const rest = pool.filter((product) => !taken.has(product.id))
      .sort((a, b) => Number(b.category === 'Top-up') - Number(a.category === 'Top-up'))
    list.push(...rest.slice(0, MIN_ITEMS - list.length))
  }
  return list.slice(0, LIMIT)
}

export function PopularProductsSection({ products, onProductSelect, onCategorySelect }: PopularProductsSectionProps) {
  const { t, productName, categoryLabel } = useLanguage()
  const [tab, setTab] = useState<Category | 'All'>('All')

  // Tabs only for categories that actually have something popular to show.
  const tabs = useMemo(() => {
    const withPopular = new Set(popularFirst(products, 'All').map((product) => product.category))
    for (const product of products) {
      if (product.salesRank || product.badge === 'Popular') withPopular.add(product.category)
    }
    const order: Category[] = ['Top-up', 'Games', 'Gift cards', 'Software', 'eBook']
    return ['All' as const, ...order.filter((category) => withPopular.has(category))]
  }, [products])
  const activeTab = tabs.includes(tab) ? tab : 'All'
  const items = useMemo(() => popularFirst(products, activeTab), [products, activeTab])
  // Repeat short lists (keeping each product's rank) so the strip never shows a gap.
  const loop = useMemo(() => {
    if (!items.length) return []
    const ranked = items.map((product, index) => ({ product, rank: index + 1 }))
    const copies = Math.ceil(MIN_TICKER_ITEMS / ranked.length)
    return Array.from({ length: copies }, () => ranked).flat()
  }, [items])

  if (!items.length) return null

  return (
    <section className="topup-section popular-section page-width" aria-labelledby="popular-heading">
      <div className="section-heading">
        <div>
          <span className="eyebrow section-eyebrow community-favorites-eyebrow">
            <Flame aria-hidden="true" size={14} />
            {t('trendingThisMonth')}
          </span>
          <h2 id="popular-heading">{t('popularNow')}<span className="heading-period">.</span></h2>
          <p className="section-subtitle">{t('popularNowSubtitle')}</p>
        </div>
        <button className="text-link" type="button" onClick={() => onCategorySelect(activeTab)}>
          {activeTab === 'Top-up' ? t('seeAllTopups') : t('seeAllProducts')} <ArrowRight size={15} />
        </button>
      </div>

      {tabs.length > 2 && (
        <div className="popular-tabs" role="group" aria-label={t('filterProducts')}>
          {tabs.map((category) => (
            <button
              aria-pressed={activeTab === category}
              className={activeTab === category ? 'filter-chip filter-chip-active' : 'filter-chip'}
              key={category}
              onClick={() => setTab(category)}
              type="button"
            >
              {category === 'All' ? t('all') : categoryLabel(category)}
            </button>
          ))}
        </div>
      )}

      <div aria-label={t('popularNow')} className="topup-ticker" role="region">
        {/* Keyed by tab so the scroll restarts from #1 when the tab changes. */}
        <div className="topup-ticker-track" key={activeTab}>
          {[false, true].map((duplicate) => (
            <div
              aria-hidden={duplicate || undefined}
              className="topup-ticker-group"
              key={duplicate ? 'duplicate' : 'primary'}
            >
              {loop.map(({ product, rank }, index) => {
                const price = product.priceLabel?.startsWith('From ')
                  ? t('from', { price: product.priceLabel.slice(5) })
                  : product.priceLabel ?? formatPrice(product.price)
                const isBest = product.salesRank === 1
                // Only the first pass is read out; repeats are decoration.
                const hidden = duplicate || index >= items.length
                return (
                  <button
                    aria-hidden={hidden || undefined}
                    aria-label={`${t('popularRank', { rank })}: ${productName(product)}, ${price}`}
                    className={`topup-ticker-item${isBest ? ' is-best' : ''}`}
                    key={`${product.id}-${index}`}
                    onClick={() => onProductSelect(product)}
                    tabIndex={hidden ? -1 : undefined}
                    type="button"
                  >
                    <span className="topup-ticker-rank" aria-hidden="true">#{rank}</span>
                    <span className={`topup-ticker-icon ${product.art}`}>
                      <ProductIcon compact product={product} />
                    </span>
                    <span className="topup-ticker-copy">
                      <strong>{productName(product)}</strong>
                      {isBest ? (
                        <span className="topup-ticker-flag is-best"><Crown aria-hidden="true" size={11} /> {t('bestSeller')}</span>
                      ) : product.availability === 'low_stock' ? (
                        <span className="topup-ticker-flag is-fast"><Zap aria-hidden="true" size={11} /> {t('sellingFast')}</span>
                      ) : null}
                      <small>{price}</small>
                    </span>
                    <ArrowUpRight aria-hidden="true" size={16} />
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
