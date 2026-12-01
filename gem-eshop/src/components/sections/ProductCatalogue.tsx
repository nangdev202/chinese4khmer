import { Search, X } from 'lucide-react'
import type { Category, Product } from '../../types/store'
import { ProductCard } from '../ProductCard'
import { useLanguage } from '../../useLanguage'

const filters: Array<Category | 'All'> = ['All', 'Top-up', 'Software', 'Games', 'Gift cards']

type ProductCatalogueProps = {
  products: Product[]
  query: string
  activeCategory: Category | 'All'
  onCategoryChange: (category: Category | 'All') => void
  onProductSelect: (product: Product) => void
  onClearQuery: () => void
  onResetFilters: () => void
  isLoading: boolean
  hasError: boolean
  onRetry: () => void
}

export function ProductCatalogue({
  products,
  query,
  activeCategory,
  onCategoryChange,
  onProductSelect,
  onClearQuery,
  onResetFilters,
  isLoading,
  hasError,
  onRetry,
}: ProductCatalogueProps) {
  const { t, categoryLabel } = useLanguage()
  return (
    <section className="catalogue-section page-width" id="catalogue">
      <div className="section-heading catalogue-heading">
        <div>
          <span className="eyebrow section-eyebrow">{t('digitalGoodies')}</span>
          <h2>{t('catalogueHeading')}<span className="heading-period">.</span></h2>
        </div>
        <span className="catalogue-count">{products.length} {t('products')}</span>
      </div>
      <div className="catalogue-filters" aria-label={t('filterProducts')}>
        {filters.map((category) => (
          <button
            className={activeCategory === category ? 'filter-chip filter-chip-active' : 'filter-chip'}
            key={category}
            onClick={() => onCategoryChange(category)}
            type="button"
          >
            {category === 'All' ? t('all') : categoryLabel(category)}
          </button>
        ))}
        {query && (
          <button className="clear-search" onClick={onClearQuery} type="button">
            {t('clearSearch')} <X size={13} />
          </button>
        )}
      </div>
      {isLoading ? (
        <p role="status">{t('loading')}</p>
      ) : hasError ? (
        <div className="empty-results" role="alert">
          <h3>{t('catalogUnavailable')}</h3>
          <button className="button button-dark" onClick={onRetry} type="button">
            {t('retry')}
          </button>
        </div>
      ) : products.length ? (
        <div className="catalogue-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} onSelect={onProductSelect} />
          ))}
        </div>
      ) : (
        <div className="empty-results">
          <Search size={25} />
          <h3>{t('noProducts')}</h3>
          <p>{t('tryDifferentSearch')}</p>
          <button className="button button-dark" onClick={onResetFilters} type="button">
            {t('seeAllProducts')}
          </button>
        </div>
      )}
    </section>
  )
}
