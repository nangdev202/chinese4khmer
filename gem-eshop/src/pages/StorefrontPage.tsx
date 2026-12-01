import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthDialog } from '../components/AuthDialog'
import { CartDrawer } from '../components/CartDrawer'
import { ProductDialog } from '../components/ProductDialog'
import { SiteLayout } from '../components/SiteLayout'
import { StoreFooter } from '../components/StoreFooter'
import { StoreHeader } from '../components/StoreHeader'
import { ToastMessage } from '../components/ToastMessage'
import { CategorySection } from '../components/sections/CategorySection'
import { HowItWorksSection } from '../components/sections/HowItWorksSection'
import { NewsletterSignup } from '../components/sections/NewsletterSignup'
import { PopularTopupsSection } from '../components/sections/PopularTopupsSection'
import { ProductCatalogue } from '../components/sections/ProductCatalogue'
import { StoreHero } from '../components/sections/StoreHero'
import type { CartItem, Category, Product } from '../types/store'
import type { StoreCustomer } from '../shared/types'
import { useLanguage } from '../useLanguage'
import { apiRequest } from '../utils/api'
import '../App.css'

type StorefrontPageProps = {
  cart: CartItem[]
  setCart: Dispatch<SetStateAction<CartItem[]>>
  customer: StoreCustomer | null
  onAuthenticated: (customer: StoreCustomer) => void
  onLogout: () => Promise<void>
}

export function StorefrontPage({
  cart,
  setCart,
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
      const result = await apiRequest<{ products: Product[] }>('/products')
      setCatalogProducts(result.products)
    } catch {
      setCatalogError(true)
    } finally {
      setCatalogLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    apiRequest<{ products: Product[] }>('/products')
      .then(({ products }) => {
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

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  function addToCart(product: Product, accountId?: string, optionId?: string) {
    const optionName = product.options?.find((option) => option.id === optionId)?.name
    setCart((items) => [
      ...items,
      {
        product,
        ...(accountId ? { playerId: accountId } : {}),
        ...(optionId && optionName ? { optionId, optionName } : {}),
      },
    ])
    setSelectedProduct(null)
    setPlayerId('')
    showToast(t('productAdded', { name: productName(product) }))
  }

  function removeFromCart(index: number) {
    setCart((items) => items.filter((_, itemIndex) => itemIndex !== index))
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
            if (customer) navigate('/profile')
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
      <PopularTopupsSection
        products={catalogProducts}
        onCategorySelect={showProducts}
        onProductSelect={setSelectedProduct}
      />
      <HowItWorksSection />
      <ProductCatalogue
        activeCategory={activeCategory}
        onCategoryChange={setActiveCategory}
        onClearQuery={() => setQuery('')}
        onProductSelect={setSelectedProduct}
        onResetFilters={resetFilters}
        products={filteredProducts}
        query={query}
        isLoading={catalogLoading}
        hasError={catalogError}
        onRetry={() => void loadCatalog()}
      />
      <NewsletterSignup onSubscribe={() => showToast(t('newsletterSuccess'))} />
    </SiteLayout>
  )
}
