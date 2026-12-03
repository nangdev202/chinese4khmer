import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthDialog } from '../components/features/AuthDialog'
import { CartDrawer } from '../components/features/CartDrawer'
import { ProductDialog } from '../components/features/ProductDialog'
import { SiteLayout } from '../components/layout/SiteLayout'
import { StoreFooter } from '../components/layout/StoreFooter'
import { StoreHeader } from '../components/layout/StoreHeader'
import { ToastMessage } from '../components/ui/ToastMessage'
import { CategorySection } from '../components/sections/CategorySection'
import { HowItWorksSection } from '../components/sections/HowItWorksSection'
import { NewsletterSignup } from '../components/sections/NewsletterSignup'
import { PopularProductsSection } from '../components/sections/PopularProductsSection'
import { ProductCatalogue } from '../components/sections/ProductCatalogue'
import { StoreHero } from '../components/sections/StoreHero'
import { RecentlyViewedSection } from '../components/sections/RecentlyViewedSection'
import { recordProductView } from '../hooks/useRecentlyViewed'
import { savedGameId } from '../utils/savedGameIds'
import type { CartItem, Category, Product, StoreCustomer } from '../types/store'
import { useLanguage } from '../i18n'
import { catalogApi } from '../api'

type StorefrontPageProps = {
  cart: CartItem[]
  onAddToCart: (product: Product, playerId?: string, optionId?: string) => void
  onRemoveFromCart: (index: number) => void
  customer: StoreCustomer | null
  onAuthenticated: (customer: StoreCustomer) => void
  onLogout: () => Promise<void>
}

export function StorefrontPage({
  cart,
  onAddToCart,
  onRemoveFromCart,
  customer,
  onAuthenticated,
  onLogout,
}: StorefrontPageProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const telegramStatus = new URLSearchParams(location.search).get('telegram')
  const showTelegramDialog = ['register', 'error', 'unavailable'].includes(telegramStatus ?? '')
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<Category | 'All'>('All')
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [playerId, setPlayerId] = useState('')
  const [toast, setToast] = useState('')
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState(false)

  async function loadCatalog() {
    setCatalogLoading(true)
    setCatalogError(false)
    try {
      setCatalogProducts(await catalogApi.listProducts())
    } catch {
      setCatalogError(true)
    } finally {
      setCatalogLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    catalogApi.listProducts()
      .then((products) => {
        if (active) setCatalogProducts(products)
      })
      .catch(() => {
        if (active) setCatalogError(true)
      })
      .finally(() => {
        if (active) setCatalogLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return catalogProducts.filter((product) => {
      const matchesCategory = activeCategory === 'All' || product.category === activeCategory
      const matchesQuery =
        normalizedQuery.length === 0 ||
        `${productName(product)} ${categoryLabel(product.category)}`.toLowerCase().includes(normalizedQuery)
      return matchesCategory && matchesQuery
    })
  }, [activeCategory, catalogProducts, categoryLabel, productName, query])

  function showProducts(category: Category | 'All') {
    setActiveCategory(category)
    document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' })
  }

  /** Opens a product: remembers it as recently viewed and pre-fills a game ID used before. */
  function selectProduct(product: Product) {
    recordProductView(product)
    setPlayerId(product.category === 'Top-up' ? savedGameId(product.id) ?? '' : '')
    setSelectedProduct(product)
  }

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  function addToCart(product: Product, accountId?: string, optionId?: string) {
    onAddToCart(product, accountId, optionId)
    setSelectedProduct(null)
    setPlayerId('')
    showToast(t('productAdded', { name: productName(product) }))
  }

  function removeFromCart(index: number) {
    onRemoveFromCart(index)
  }

  function handleSearch(search: string) {
    setQuery(search)
    if (search) {
      document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  function resetFilters() {
    setQuery('')
    setActiveCategory('All')
  }

  return (
    <SiteLayout
      footer={<StoreFooter onCategorySelect={showProducts} />}
      header={
        <StoreHeader
          cartCount={cart.length}
          onCartOpen={() => setCartOpen(true)}
          onCategorySelect={showProducts}
          onLogin={() => {
            if (customer) navigate('/account')
            else setAuthOpen(true)
          }}
          customer={customer}
          onLogout={onLogout}
          onSearch={handleSearch}
          query={query}
        />
      }
      overlay={
        <>
          {(authOpen || showTelegramDialog) && (
            <AuthDialog
              initialError={
                telegramStatus === 'error'
                  ? t('telegramLoginFailed')
                  : telegramStatus === 'unavailable'
                    ? t('telegramSetupRequired')
                    : ''
              }
              initialStep={telegramStatus === 'register' ? 'telegram-email' : 'options'}
              onAuthenticated={onAuthenticated}
              onClose={() => {
                setAuthOpen(false)
                if (telegramStatus) {
                  navigate(`${location.pathname}${location.hash}`, { replace: true })
                }
              }}
            />
          )}
          {selectedProduct && (
            <ProductDialog
              key={selectedProduct.id}
              onAdd={addToCart}
              onClose={() => setSelectedProduct(null)}
              onPlayerIdChange={setPlayerId}
              playerId={playerId}
              product={selectedProduct}
            />
          )}
          {cartOpen && (
            <CartDrawer
              items={cart}
              onBrowse={() => {
                setCartOpen(false)
                showProducts('All')
              }}
              onCheckout={() => {
                setCartOpen(false)
                navigate('/checkout')
              }}
              onClose={() => setCartOpen(false)}
              onRemove={removeFromCart}
            />
          )}
          {toast && <ToastMessage message={toast} onDismiss={() => setToast('')} />}
        </>
      }
    >
      <StoreHero onExplore={() => showProducts('All')} />
      <CategorySection onCategorySelect={showProducts} products={catalogProducts} />
      <PopularProductsSection
        products={catalogProducts}
        onCategorySelect={showProducts}
        onProductSelect={selectProduct}
      />
      <HowItWorksSection />
      <ProductCatalogue
        activeCategory={activeCategory}
        onCategoryChange={setActiveCategory}
        onClearQuery={() => setQuery('')}
        onProductSelect={selectProduct}
        onResetFilters={resetFilters}
        products={filteredProducts}
        query={query}
        isLoading={catalogLoading}
        hasError={catalogError}
        onRetry={() => void loadCatalog()}
      />
      <RecentlyViewedSection onSelect={selectProduct} />
      <NewsletterSignup onSubscribe={() => showToast(t('newsletterSuccess'))} />
    </SiteLayout>
  )
}
