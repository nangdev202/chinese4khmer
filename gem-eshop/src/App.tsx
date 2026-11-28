import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { AccountPageFrame } from './components/AccountPageFrame'
import { AuthPage } from './pages/AuthPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { OrderHistoryPage } from './pages/OrderHistoryPage'
import { StorefrontPage } from './pages/StorefrontPage'
import { LanguageProvider } from './i18n'
import type { CartItem, StoreCustomer, StoreOrder } from './types/store'
import { loadOrders, saveOrders } from './utils/orderStorage'
import { useLanguage } from './useLanguage'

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

function App() {
  const [cart, setCart] = useState<CartItem[]>([])
  const [orders, setOrders] = useState<StoreOrder[]>(loadOrders)
  const [customer, setCustomer] = useState<StoreCustomer | null>(null)

  useEffect(() => {
    saveOrders(orders)
  }, [orders])

  function placeOrder(name: string, email: string) {
    const order: StoreOrder = {
      id: `GEM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      name,
      email,
      itemCount: cart.length,
      total: cart.reduce((sum, item) => sum + item.product.price, 0),
      status: 'Awaiting payment',
    }
    setOrders((existingOrders) => [order, ...existingOrders])
    setCart([])
    return order
  }

  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<StorefrontPage cart={cart} setCart={setCart} />} path="/" />
          <Route element={<AuthPage mode="login" onAuthenticated={setCustomer} />} path="/login" />
          <Route element={<AuthPage mode="signup" onAuthenticated={setCustomer} />} path="/signup" />
          <Route
            element={<CheckoutPage customer={customer} items={cart} onPlaceOrder={placeOrder} />}
            path="/checkout"
          />
          <Route element={<OrderHistoryPage customer={customer} orders={orders} />} path="/orders" />
          <Route element={<NotFoundPage />} path="*" />
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  )
}

export default App
