import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import type { ComponentType } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { authApi, ordersApi, paymentsApi, walletApi } from '../api'
import { CartContext } from './cartContext'
import { FavoritesProvider } from './FavoritesProvider'
import { PageLoading } from '../components/ui/PageLoading'
import { preferredPaymentCurrency } from '../hooks/useBakongPayment'
import { useCart } from '../hooks/useCart'
import { SessionContext } from './sessionContext'
import type { CartItem, OrderPaymentMethod, PaymentMethod, StoreCustomer, StoreOrder } from '../types/store'

/** Each page is its own chunk, loaded on first visit. */
// oxlint-disable-next-line typescript/no-explicit-any -- ComponentType<any> is React's own constraint for lazy()
function lazyPage<M extends Record<K, ComponentType<any>>, K extends keyof M & string>(load: () => Promise<M>, name: K) {
  return lazy(() => load().then((module) => ({ default: module[name] })))
}

const AuthPage = lazyPage(() => import('../pages/AuthPage'), 'AuthPage')
const CheckoutPage = lazyPage(() => import('../pages/CheckoutPage'), 'CheckoutPage')
const HelpPage = lazyPage(() => import('../pages/HelpPage'), 'HelpPage')
const NotFoundPage = lazyPage(() => import('../pages/NotFoundPage'), 'NotFoundPage')
const ProductDetailPage = lazyPage(() => import('../pages/ProductDetailPage'), 'ProductDetailPage')
const StorefrontPage = lazyPage(() => import('../pages/StorefrontPage'), 'StorefrontPage')

// Customer account panel (/account/*)
const AccountLayout = lazyPage(() => import('../pages/account/AccountLayout'), 'AccountLayout')
const AccountDashboardPage = lazyPage(() => import('../pages/account/AccountDashboardPage'), 'AccountDashboardPage')
const AccountOrdersPage = lazyPage(() => import('../pages/account/AccountOrdersPage'), 'AccountOrdersPage')
const AccountOrderDetailPage = lazyPage(() => import('../pages/account/AccountOrderDetailPage'), 'AccountOrderDetailPage')
const AccountWishlistPage = lazyPage(() => import('../pages/account/AccountWishlistPage'), 'AccountWishlistPage')
const AccountSupportPage = lazyPage(() => import('../pages/account/AccountSupportPage'), 'AccountSupportPage')
const AccountTicketPage = lazyPage(() => import('../pages/account/AccountSupportPage'), 'AccountTicketPage')
const AccountProfilePage = lazyPage(() => import('../pages/account/AccountProfilePage'), 'AccountProfilePage')

// Admin panel (/admin/*)
const AdminLayout = lazyPage(() => import('../pages/admin/AdminLayout'), 'AdminLayout')
const AdminDashboardPage = lazyPage(() => import('../pages/admin/AdminDashboardPage'), 'AdminDashboardPage')
const AdminOrdersPage = lazyPage(() => import('../pages/admin/AdminOrdersPage'), 'AdminOrdersPage')
const AdminOrderDetailPage = lazyPage(() => import('../pages/admin/AdminOrderDetailPage'), 'AdminOrderDetailPage')
const AdminProductsPage = lazyPage(() => import('../pages/admin/AdminProductsPage'), 'AdminProductsPage')
const AdminCustomersPage = lazyPage(() => import('../pages/admin/AdminCustomersPage'), 'AdminCustomersPage')
const AdminCustomerDetailPage = lazyPage(() => import('../pages/admin/AdminCustomersPage'), 'AdminCustomerDetailPage')
const AdminSupportPage = lazyPage(() => import('../pages/admin/AdminSupportPage'), 'AdminSupportPage')
const AdminTicketPage = lazyPage(() => import('../pages/admin/AdminSupportPage'), 'AdminTicketPage')
const AdminPaymentsPage = lazyPage(() => import('../pages/admin/AdminPaymentsPage'), 'AdminPaymentsPage')
const AdminSettingsPage = lazyPage(() => import('../pages/admin/AdminSettingsPage'), 'AdminSettingsPage')
const AdminFulfillmentPage = lazyPage(() => import('../pages/admin/AdminFulfillmentPage'), 'AdminFulfillmentPage')
const AdminActivityPage = lazyPage(() => import('../pages/admin/AdminActivityPage'), 'AdminActivityPage')
const AdminInventoryPage = lazyPage(() => import('../pages/admin/AdminInventoryPage'), 'AdminInventoryPage')
const AdminInventoryDetailPage = lazyPage(() => import('../pages/admin/AdminInventoryPage'), 'AdminInventoryDetailPage')
const AdminPromotionsPage = lazyPage(() => import('../pages/admin/AdminPromotionsPage'), 'AdminPromotionsPage')
const AdminPromotionEditorPage = lazyPage(() => import('../pages/admin/AdminPromotionsPage'), 'AdminPromotionEditorPage')
const AdminReportsPage = lazyPage(() => import('../pages/admin/AdminReportsPage'), 'AdminReportsPage')
const AdminPosPage = lazyPage(() => import('../pages/admin/AdminPosPage'), 'AdminPosPage')
const AdminSuppliersExpensesPage = lazyPage(() => import('../pages/admin/AdminSuppliersExpensesPage'), 'AdminSuppliersExpensesPage')

/** Old URLs (/orders, /profile, /wishlist) now live in the account panel; keep links working. */
function RedirectTo({ to }: { to: string }) {
  const location = useLocation()
  return <Navigate replace to={`${to}${location.search}`} />
}

/** Routes plus the app-wide state they share: session, orders, and cart. */
export function AppRoutes() {
  const location = useLocation()
  const navigate = useNavigate()
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/signup'
  const cart = useCart()
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [customer, setCustomerState] = useState<StoreCustomer | null>(null)
  const [sessionChecked, setSessionChecked] = useState(false)

  const setCustomer = useCallback((user: StoreCustomer | null) => {
    setCustomerState(user)
    setSessionChecked(true)
  }, [])

  const updateOrderPaymentStatus = useCallback((orderId: string, status: StoreOrder['status']) => {
    setOrders((current) => current.map((order) => order.id === orderId ? { ...order, status } : order))
  }, [])

  /** Applies an order the API returned (paid from wallet, cancelled), keeping client-only fields. */
  const updateOrder = useCallback((updated: StoreOrder) => {
    setOrders((current) => current.map((order) => order.id === updated.id ? { ...order, ...updated } : order))
  }, [])

  useEffect(() => {
    if (isAuthRoute) return
    authApi.session()
      .then((user) => {
        setCustomer(user)
        if (!user) setOrders([])
      })
      .catch(() => {
        setCustomer(null)
        setOrders([])
      })
  }, [isAuthRoute, setCustomer])

  useEffect(() => {
    if (!customer) return
    ordersApi.list()
      .then((savedOrders) => setOrders(savedOrders))
      .catch(() => setOrders([]))
  }, [customer])

  /**
   * Creates the order, then starts payment with the chosen method: a KHQR is generated right away,
   * card payments redirect to Stripe Checkout, Telegram gets an invoice link to open.
   */
  function rememberOrder(order: StoreOrder) {
    setOrders((current) => [order, ...current.filter(({ id }) => id !== order.id)])
  }

  async function startPayment(order: StoreOrder, method: OrderPaymentMethod) {
    if (method === 'wallet') return order
    try {
      if (method === 'card') {
        const { url } = await paymentsApi.stripeCheckout(order.id)
        window.location.assign(url)
        return order
      }
      if (method === 'telegram') {
        order.paymentUrl = (await paymentsApi.telegramInvoice(order.id)).url
        return order
      }
      const payment = await paymentsApi.generateQr(order.id, preferredPaymentCurrency())
      order.paymentQr = payment.qr
      order.paymentReference = payment.reference
      order.paymentExpiresAt = payment.expiresAt
      order.paymentDeeplink = payment.deeplink
      order.paymentCurrency = payment.currency
      order.paymentAmount = payment.amount
    } catch (error) {
      // The order exists; the customer can retry payment (or switch method) from the panel.
      order.paymentError = error instanceof Error ? error.message : 'Payment could not be started'
      if (method === 'card') navigate(`/account/orders?created=${encodeURIComponent(order.id)}`)
    }
    rememberOrder(order)
    return order
  }

  async function placeOrder(name: string, email: string, orderItems: CartItem[], method: OrderPaymentMethod, promotionCode?: string) {
    const order = await ordersApi.create({ name, email }, orderItems, method, promotionCode)
    rememberOrder(order)
    // Clear the cart only once payment is ready, so checkout never flashes "Your cart is empty"
    // while the KHQR code is being generated.
    const started = await startPayment(order, method)
    cart.clear()
    return started
  }

  async function createWalletTopup(amount: number, method: PaymentMethod) {
    const order = await walletApi.createTopup(amount, method)
    rememberOrder(order)
    return startPayment(order, method)
  }

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined)
    setCustomer(null)
    setOrders([])
    navigate('/')
  }, [navigate, setCustomer])

  const session = useMemo(
    () => ({ customer, sessionChecked, setCustomer, logout }),
    [customer, logout, sessionChecked, setCustomer],
  )

  return (
    <SessionContext.Provider value={session}>
    <CartContext.Provider value={cart}>
    <FavoritesProvider customer={customer}>
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route
          element={
            <StorefrontPage
              cart={cart.items}
              customer={customer}
              onAddToCart={cart.add}
              onAuthenticated={setCustomer}
              onLogout={logout}
              onRemoveFromCart={cart.remove}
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
              items={cart.items}
              onPaymentStatusChange={updateOrderPaymentStatus}
              onPlaceOrder={placeOrder}
            />
          }
          path="/checkout"
        />
        <Route
          element={
            <ProductDetailPage
              cartItems={cart.items}
              onAddToCart={cart.add}
              onRemoveFromCart={cart.remove}
            />
          }
          path="/products/:productId"
        />
        <Route element={<HelpPage />} path="/help" />

        <Route element={<AccountLayout />} path="/account">
          <Route
            element={
              <AccountDashboardPage
                onCreateTopup={createWalletTopup}
                onPaymentStatusChange={updateOrderPaymentStatus}
                orders={orders}
              />
            }
            index
          />
          <Route element={<AccountOrdersPage onOrderChange={updateOrder} onPaymentStatusChange={updateOrderPaymentStatus} orders={orders} />} path="orders" />
          <Route element={<AccountOrderDetailPage onOrderChange={updateOrder} onPaymentStatusChange={updateOrderPaymentStatus} orders={orders} />} path="orders/:orderId" />
          <Route element={<AccountWishlistPage />} path="wishlist" />
          <Route element={<AccountSupportPage orders={orders} />} path="support" />
          <Route element={<AccountTicketPage />} path="support/:ticketId" />
          <Route element={<AccountProfilePage />} path="profile" />
        </Route>
        <Route element={<RedirectTo to="/account/orders" />} path="/orders" />
        <Route element={<RedirectTo to="/account/profile" />} path="/profile" />
        <Route element={<RedirectTo to="/account/wishlist" />} path="/wishlist" />

        <Route element={<AdminLayout />} path="/admin">
          <Route element={<AdminDashboardPage />} index />
          <Route element={<AdminOrdersPage />} path="orders" />
          <Route element={<AdminOrderDetailPage />} path="orders/:orderId" />
          <Route element={<AdminProductsPage />} path="products" />
          <Route element={<AdminCustomersPage />} path="customers" />
          <Route element={<AdminCustomerDetailPage />} path="customers/:userId" />
          <Route element={<AdminSupportPage />} path="support" />
          <Route element={<AdminTicketPage />} path="support/:ticketId" />
          <Route element={<AdminPaymentsPage />} path="payments" />
          <Route element={<AdminSettingsPage />} path="settings" />
          <Route element={<AdminFulfillmentPage />} path="fulfillment" />
          <Route element={<AdminActivityPage />} path="activity" />
          <Route element={<AdminInventoryPage />} path="inventory" />
          <Route element={<AdminPromotionsPage />} path="promotions" />
          <Route element={<AdminPromotionEditorPage />} path="promotions/:promotionId" />
          <Route element={<AdminReportsPage />} path="reports" />
          <Route element={<AdminPosPage />} path="pos" />
          <Route element={<AdminSuppliersExpensesPage />} path="suppliers-expenses" />
          <Route element={<AdminInventoryDetailPage />} path="inventory/:productId" />
        </Route>
        <Route element={<NotFoundPage />} path="*" />
      </Routes>
    </Suspense>
    </FavoritesProvider>
    </CartContext.Provider>
    </SessionContext.Provider>
  )
}
