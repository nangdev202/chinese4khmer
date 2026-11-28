import React, { useState } from 'react'
import { usePreferences } from '../context/preferences'

interface CartItem {
  id: number
  name: string
  price: string
  quantity: number
}

const CartSection: React.FC = () => {
  const { t, formatPrice, formatTotal } = usePreferences()
  const [items, setItems] = useState<CartItem[]>([])
  const [isCartOpen, setIsCartOpen] = useState(false)

  const removeItem = (id: number) => {
    setItems(prev => prev.filter(i => i.id !== id))
  }

  const total = items.reduce(
    (sum, item) => sum + parseFloat(item.price) * item.quantity,
    0
  )

  return (
    <div>
      <div className="md:hidden">
        <button
          onClick={() => setIsCartOpen(true)}
          className="fixed top-6 right-6 bg-primary text-white px-5 py-3 rounded-full font-semibold shadow-lg hover:shadow-xl transition-all hover:scale-105 z-50 flex items-center gap-2"
        >
          🛒 {t('nav.cart')} ({items.length})
        </button>
      </div>

      {isCartOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setIsCartOpen(false)}
          />
          <div className="relative z-10 bg-white w-full max-w-md rounded-2xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100 animate-[fadeInUp_0.4s_ease-out_forwards]">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">{t('cart.title')}</h2>
              <button
                className="text-gray-400 hover:text-gray-600"
                onClick={() => setIsCartOpen(false)}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {items.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                  🛒
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">{t('cart.empty')}</h3>
                <p className="text-gray-500 text-sm">{t('cart.empty.desc')}</p>
                <button
                  onClick={() => setIsCartOpen(false)}
                  className="mt-6 text-primary font-medium hover:text-primary/90 transition-colors"
                >
                  {t('cart.continue')}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {items.map((item) => (
                  <div key={item.id} className="flex gap-4 items-center py-3 border-b border-gray-50 last:border-0">
                    <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400 text-sm">
                      {item.quantity}
                    </div>
                    <div className="flex-1">
                      <div className="font-medium text-gray-900 text-sm">{item.name}</div>
                      <div className="text-xs text-gray-500">{item.quantity} × {formatPrice(Number(item.price))}</div>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-gray-400 hover:text-red-500 transition-colors"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                ))}
                <div className="pt-4 border-t border-gray-100">
                  <div className="flex justify-between items-center mb-6">
                    <span className="text-lg font-semibold text-gray-900">{t('cart.total')}</span>
                    <span className="text-xl font-bold text-primary">
                      {formatTotal(total)}
                    </span>
                  </div>
                  <button
                    className="w-full bg-primary text-white py-4 rounded-xl font-bold text-lg shadow-lg hover:bg-primary/90 hover:shadow-xl transition-all active:scale-95"
                    disabled={items.length === 0}
                  >
                    {t('cart.checkout')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default CartSection