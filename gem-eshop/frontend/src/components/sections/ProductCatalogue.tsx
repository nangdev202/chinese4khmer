import { useState } from 'react'
import { ArrowDownUp, Heart, Search, X } from 'lucide-react'
import { useFavorites } from '../../app/favoritesContext'
import type { Category, Product } from '../../types/store'
import { PageLoading } from '../ui/PageLoading'
import { ProductCard } from '../features/ProductCard'
import { useLanguage } from '../../i18n'

const filters: Array<Category | 'All'> = ['All', 'Top-up', 'Software', 'Games', 'Gift cards', 'eBook']

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'name' | 'sale'
const SORT_STORAGE_KEY = 'gem-catalogue-sort'

function loadSort(): SortKey {
  try {
    const saved = window.localStorage.getItem(SORT_STORAGE_KEY)
    return saved === 'price-asc' || saved === 'price-desc' || saved === 'name' || saved === 'sale' ? saved : 'featured'
  } catch {
    return 'featured'
  }
}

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
  filterByPopular = false,
}: ProductCatalogueProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const favorites = useFavorites()
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [sort, setSortState] = useState<SortKey>(loadSort)

  function setSort(next: SortKey) {
    setSortState(next)
    try { window.localStorage.setItem(SORT_STORAGE_KEY, next) } catch { /* per-visit only */ }
  }

  // Filter products by category and popularity
  let filteredProducts = products.filter((product) => {
    if (activeCategory !== 'All' && product.category !== activeCategory) return false
    return true
  })

  // Filter by popular products if requested
  if (filterByPopular) {
    filteredProducts = filteredProducts.filter((product) => product.badge === 'Popular')
  }
  if (favoritesOnly) {
    filteredProducts = filteredProducts.filter((product) => favorites.isFavorite(product.id))
  }
  if (sort !== 'featured') {
    // Sold-out items stay at the end whatever the order.
    const soldOut = (product: Product) => product.availability === 'out_of_stock' ? 1 : 0
    const compare: Record<Exclude<SortKey, 'featured'>, (a: Product, b: Product) => number> = {
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      name: (a, b) => productName(a).localeCompare(productName(b)),
      sale: (a, b) => Number(Boolean(b.sale)) - Number(Boolean(a.sale)) || a.price - b.price,
    }
    filteredProducts = [...filteredProducts].sort((a, b) => soldOut(a) - soldOut(b) || compare[sort](a, b))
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
        <button
          aria-pressed={favoritesOnly}
          className={`filter-chip filter-chip-favorites${favoritesOnly ? ' filter-chip-active' : ''}`}
          onClick={() => setFavoritesOnly((current) => !current)}
          type="button"
        >
          <Heart size={13} fill={favoritesOnly ? 'currentColor' : 'none'} aria-hidden="true" /> {t('favoritesFilter')}
          {favorites.count > 0 && <span className="filter-chip-count">{favorites.count}</span>}
        </button>
        <label className="catalogue-sort">
          <ArrowDownUp size={13} aria-hidden="true" />
          <span className="sr-only">{t('sortBy')}</span>
          <select onChange={(event) => setSort(event.target.value as SortKey)} value={sort}>
            <option value="featured">{t('sortFeatured')}</option>
            <option value="price-asc">{t('sortPriceAsc')}</option>
            <option value="price-desc">{t('sortPriceDesc')}</option>
            <option value="name">{t('sortName')}</option>
            <option value="sale">{t('sortOnSale')}</option>
          </select>
        </label>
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
          <h3>{favoritesOnly && favorites.count === 0 ? t('favoritesEmptyTitle') : t('noProducts')}</h3>
          <p>{favoritesOnly && favorites.count === 0 ? t('favoritesEmptyHint') : t('tryDifferentSearch')}</p>
          <button className="button button-dark" onClick={() => { setFavoritesOnly(false); onResetFilters() }} type="button">
            {t('seeAllProducts')}
          </button>
        </div>
      )}
    </section>
  )
}
