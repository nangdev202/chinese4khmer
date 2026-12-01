import { ArrowRight, ArrowUpRight } from 'lucide-react'
import type { Category, Product } from '../../types/store'
import { ProductCard } from '../ProductCard'
import { useLanguage } from '../../useLanguage'
import { ProductIcon } from '../ProductIcon'

type PopularTopupsSectionProps = {
  products: Product[]
  onProductSelect: (product: Product) => void
  onCategorySelect: (category: Category) => void
}

export function PopularTopupsSection({
  products,
  onProductSelect,
  onCategorySelect,
}: PopularTopupsSectionProps) {
  const { t, productName } = useLanguage()
  const topups = products.filter((product) => product.category === 'Top-up')
  const topPicks = topups.slice(0, 4)
  const topTen = topups.slice(0, 5)
  return (
    <section className="topup-section page-width">
      <div className="section-heading">
        <div>
          <span className="eyebrow section-eyebrow">{t('communityFavorites')}</span>
          <h2>{t('popularTopups')}<span className="heading-period">.</span></h2>
          <p className="section-subtitle">{t('nextWin')}</p>
        </div>
        <button className="text-link" type="button" onClick={() => onCategorySelect('Top-up')}>
          {t('seeAllTopups')} <ArrowRight size={15} />
        </button>
      </div>
      <div className="topup-layout">
        <div className="featured-products">
          {topPicks.map((product) => (
            <ProductCard key={product.id} product={product} onSelect={onProductSelect} />
          ))}
        </div>
        <aside className="ranking-card">
          <div className="ranking-heading">
            <span><span className="ranking-dot" /> {t('trendingWeek')}</span>
            <span className="ranking-arrow">↗</span>
          </div>
          <h3>{t('playerFavoritesFirst')}<br />{t('playerFavoritesSecond')}</h3>
          <div className="ranking-list">
            {topTen.map((product, index) => (
              <button
                className="ranking-item"
                key={`${product.id}-${index}`}
                onClick={() => onProductSelect(product)}
                type="button"
              >
                <span className="ranking-number">0{index + 1}</span>
                <span className={`ranking-mini ${product.art}`}>
                  <ProductIcon compact product={product} />
                </span>
                <span className="ranking-name">{productName(product)}</span>
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
          <button className="ranking-link" type="button" onClick={() => onCategorySelect('Top-up')}>
            {t('exploreTopups')} <ArrowRight size={14} />
          </button>
        </aside>
      </div>
    </section>
  )
}
