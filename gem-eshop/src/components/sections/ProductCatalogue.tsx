import { Search, X } from 'lucide-react'
import type { Category, Product } from '../../types/store'
import { PageLoading } from '../PageLoading'
import { ProductCard } from '../ProductCard'
import { useLanguage } from '../../useLanguage'

const filters: Array<Category | 'All'> = ['All', 'Top-up', 'Software', 'Games', 'Gift cards', 'eBook']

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
  // Reordering state for animated list reordering
  isReordering?: boolean
  reorderProduct?: (productId: string, newIndex: number) => void
  moveProductFrom?: string
  // Filter by popular products
  filterByPopular?: boolean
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
  isReordering = false,
  reorderProduct,
  moveProductFrom,
  filterByPopular = false,
}: ProductCatalogueProps) {
  const { t, categoryLabel } = useLanguage()

  // Filter products by category and popularity
  let filteredProducts = products.filter((product) => {
    if (activeCategory !== 'All' && product.category !== activeCategory) return false
    return true
  })

  // Filter by popular products if requested
  if (filterByPopular) {
    filteredProducts = filteredProducts.filter((product) => product.badge === 'Popular')
  }
  return (
    <section className="catalogue-section page-width" id="catalogue">
      <div className="section-heading catalogue-heading">
        <div>
          <span className="eyebrow section-eyebrow">{t('digitalGoodies')}</span>
          <h2>{t('catalogueHeading')}<span className="heading-period">.</span></h2>
        </div>
        <span className="catalogue-count">{filteredProducts.length} {t('products')}</span>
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
        <PageLoading inline />
      ) : hasError ? (
        <div className="empty-results" role="alert">
          <h3>{t('catalogUnavailable')}</h3>
          <button className="button button-dark" onClick={onRetry} type="button">
            {t('retry')}
          </button>
        </div>
      ) : filteredProducts.length ? (
        <div className="catalogue-grid">
          {filteredProducts.map((product) => (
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
