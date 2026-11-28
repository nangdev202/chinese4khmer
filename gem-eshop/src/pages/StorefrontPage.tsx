import { useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { useNavigate } from 'react-router-dom'
import { CartDrawer } from '../components/CartDrawer'
import { ProductDialog } from '../components/ProductDialog'
import { StoreFooter } from '../components/StoreFooter'
import { StoreHeader } from '../components/StoreHeader'
import { ToastMessage } from '../components/ToastMessage'
import { CategorySection } from '../components/sections/CategorySection'
import { HowItWorksSection } from '../components/sections/HowItWorksSection'
import { NewsletterSignup } from '../components/sections/NewsletterSignup'
import { PopularTopupsSection } from '../components/sections/PopularTopupsSection'
import { ProductCatalogue } from '../components/sections/ProductCatalogue'
import { StoreHero } from '../components/sections/StoreHero'
import { products as catalogProducts } from '../data/products'
import type { CartItem, Category, Product } from '../types/store'
import { useLanguage } from '../useLanguage'
import '../App.css'

type StorefrontPageProps = {
  cart: CartItem[]
  setCart: Dispatch<SetStateAction<CartItem[]>>
}

export function StorefrontPage({ cart, setCart }: StorefrontPageProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<Category | 'All'>('All')
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [playerId, setPlayerId] = useState('')
  const [toast, setToast] = useState('')

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return catalogProducts.filter((product) => {
      const matchesCategory = activeCategory === 'All' || product.category === activeCategory
      const matchesQuery =
        normalizedQuery.length === 0 ||
        `${productName(product)} ${categoryLabel(product.category)}`.toLowerCase().includes(normalizedQuery)
      return matchesCategory && matchesQuery
    })
  }, [activeCategory, categoryLabel, productName, query])

  function showProducts(category: Category | 'All') {
    setActiveCategory(category)
    document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' })
  }

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  function addToCart(product: Product) {
    setCart((items) => [
      ...items,
      {
        product,
        ...(product.category === 'Top-up' && playerId.trim()
          ? { playerId: playerId.trim() }
          : {}),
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
    <div className="site-shell">
      <StoreHeader
        cartCount={cart.length}
        onCartOpen={() => setCartOpen(true)}
        onCategorySelect={showProducts}
        onLogin={() => navigate('/login')}
        onSearch={handleSearch}
        query={query}
      />
      <main>
        <StoreHero onExplore={() => showProducts('All')} />
        <CategorySection onCategorySelect={showProducts} />
        <PopularTopupsSection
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
        />
        <NewsletterSignup onSubscribe={() => showToast(t('newsletterSuccess'))} />
      </main>
      <StoreFooter onCategorySelect={showProducts} />
      {selectedProduct && (
        <ProductDialog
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
    </div>
  )
}
