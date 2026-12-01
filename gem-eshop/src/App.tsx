import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AccountPageFrame } from './components/AccountPageFrame'
import { PageLoading } from './components/PageLoading'
import { LanguageProvider } from './i18n'
import type { CartItem, StoreCustomer, StoreOrder } from './types/store'
import { useLanguage } from './useLanguage'
import { apiRequest } from './utils/api'
import './App.css'

const AdminPage = lazy(() => import('./pages/AdminPage').then(({ AdminPage }) => ({ default: AdminPage })))
const AuthPage = lazy(() => import('./pages/AuthPage').then(({ AuthPage }) => ({ default: AuthPage })))
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then(({ CheckoutPage }) => ({ default: CheckoutPage })))
const HelpPage = lazy(() => import('./pages/HelpPage').then(({ HelpPage }) => ({ default: HelpPage })))
const OrderHistoryPage = lazy(() => import('./pages/OrderHistoryPage').then(({ OrderHistoryPage }) => ({ default: OrderHistoryPage })))
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage').then(({ ProductDetailPage }) => ({ default: ProductDetailPage })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(({ ProfilePage }) => ({ default: ProfilePage })))
const StorefrontPage = lazy(() => import('./pages/StorefrontPage').then(({ StorefrontPage }) => ({ default: StorefrontPage })))
const WishlistPage = lazy(() => import('./pages/WishlistPage').then(({ WishlistPage }) => ({ default: WishlistPage })))

function NotFoundPage() {
  const { t } = useLanguage()
  return (
    <AccountPageFrame>
      <section className="account-card utility-empty">
        <h1>{t('notFoundTitle')}</h1>
        <p>{t('notFoundDescription')}</p>
        <Link className="button button-dark" to="/">{t('backToStore')}</Link>
      </section>
    </AccountPageFrame>
  )
}

function AppRoutes() {
  const location = useLocation()
  const navigate = useNavigate()
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/signup'
  const [cart, setCart] = useState<CartItem[]>(() =>
    JSON.parse(localStorage.getItem('gemcart') || '[]'),
  )
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [customer, setCustomer] = useState<StoreCustomer | null>(null)

  const updateOrderPaymentStatus = useCallback((
    orderId: string,
    status: StoreOrder['status'],
  ) => {
    setOrders((current) => current.map((order) =>
      order.id === orderId ? { ...order, status } : order,
    ))
  }, [])

  useEffect(() => {
    localStorage.setItem('gemcart', JSON.stringify(cart))
  }, [cart])

  useEffect(() => {
    if (isAuthRoute) return
    apiRequest<{ user: StoreCustomer }>('/auth/me')
      .then(({ user }) => setCustomer(user))
      .catch(() => {
        setCustomer(null)
        setOrders([])
      })
  }, [isAuthRoute])

  useEffect(() => {
    if (!customer) return
    apiRequest<{ orders: StoreOrder[] }>('/orders')
      .then(({ orders: savedOrders }) => setOrders(savedOrders))
      .catch(() => setOrders([]))
  }, [customer])

  async function placeOrder(name: string, email: string, orderItems: CartItem[]) {
    const result = await apiRequest<{ order: StoreOrder }>('/orders', {
      method: 'POST',
      body: JSON.stringify({
        name,
        email,
        items: orderItems.map(({ product, playerId, optionId }) => ({
          productId: product.id,
          ...(optionId ? { optionId } : {}),
          playerId,
        })),
      }),
    })
    try {
      const payment = await apiRequest<{
        qr: string
        reference: string
        expiresAt: string
      }>('/payments/bakong/qr', {
        method: 'POST',
        body: JSON.stringify({ orderId: result.order.id }),
      })
      result.order.paymentQr = payment.qr
      result.order.paymentReference = payment.reference
      result.order.paymentExpiresAt = payment.expiresAt
    } catch (error) {
      result.order.paymentError = error instanceof Error ? error.message : 'Payment QR generation failed'
    }
    setOrders((existingOrders) => [result.order, ...existingOrders])
    setCart([])
    return result.order
  }

  async function logout() {
    await apiRequest<null>('/auth/logout', { method: 'POST' })
    setCustomer(null)
    setOrders([])
    if (location.pathname !== '/') navigate('/')
  }

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route
          element={
            <StorefrontPage
              cart={cart}
              customer={customer}
              onLogout={logout}
              onAuthenticated={setCustomer}
              setCart={setCart}
            />
          }
          path="/"
        />
        <Route element={<AuthPage mode="login" onAuthenticated={setCustomer} />} path="/login" />
        <Route element={<AuthPage mode="signup" onAuthenticated={setCustomer} />} path="/signup" />
        <Route
          element={
            <CheckoutPage
              customer={customer}
              items={cart}
              onPaymentStatusChange={updateOrderPaymentStatus}
              onPlaceOrder={placeOrder}
            />
          }
          path="/checkout"
        />
        <Route
          element={
            <OrderHistoryPage
              customer={customer}
              onPaymentStatusChange={updateOrderPaymentStatus}
              orders={orders}
            />
          }
          path="/orders"
        />
        <Route
          element={
            <ProductDetailPage
              cartItems={cart}
              onAddToCart={(product, playerId, optionId) => {
                const optionName = product.options?.find((option) => option.id === optionId)?.name
                setCart((items) => [
                  ...items,
                  {
                    product,
                    ...(playerId ? { playerId } : {}),
                    ...(optionId && optionName ? { optionId, optionName } : {}),
                  },
                ])
              }}
              onRemoveFromCart={(index) => setCart((items) => items.filter((_, itemIndex) => itemIndex !== index))}
            />
          }
          path="/products/:productId"
        />
        <Route element={<ProfilePage onCustomerUpdated={setCustomer} />} path="/profile" />
        <Route element={<WishlistPage />} path="/wishlist" />
        <Route element={<HelpPage />} path="/help" />
        <Route element={<AdminPage />} path="/admin" />
        <Route element={<NotFoundPage />} path="*" />
      </Routes>
    </Suspense>
  )
}

function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </LanguageProvider>
  )
}

export default App
