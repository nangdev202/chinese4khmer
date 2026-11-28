import React, { useState, useEffect } from 'react'
import ProductCard from './ProductCard'
import { usePreferences } from '../context/preferences'

const API_URL = 'http://localhost:4000/api'

const CatalogSection: React.FC = () => {
  const { t } = usePreferences()
  const [sortBy, setSortBy] = useState<'pop' | 'low' | 'high'>('pop')
  const [products, setProducts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`${API_URL}/products`)
      .then(res => res.json())
      .then(data => {
        setProducts(data)
        setLoading(false)
      })
      .catch(err => {
        console.error('Failed to fetch products:', err)
        setLoading(false)
      })
  }, [])

  const sortedProducts = [...products].sort((a, b) => {
    if (sortBy === 'low') return parseFloat(a.price) - parseFloat(b.price)
    if (sortBy === 'high') return parseFloat(b.price) - parseFloat(a.price)
    return 0
  })

  if (loading) {
    return (
      <section className="py-24 px-6">
        <div className="max-w-7xl mx-auto flex justify-center items-center min-h-[500px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-primary mx-auto mb-6"></div>
            <p className="text-gray-600 text-lg font-medium">{t('catalog.loading')}</p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="py-24 px-5 sm:px-8 bg-[#f7fafb]">
      <div className="max-w-[1180px] mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 mb-12">
          <div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">
              {t('catalog.title')}
            </h2>
            <p className="text-gray-600">
              {t('catalog.description')}
            </p>
            <p className="mt-2 text-xs font-medium text-slate-400">
              {t('catalog.rate')}
            </p>
          </div>
          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-white border border-emerald-950/8 shadow-sm overflow-x-auto">
            <span className="text-gray-600 text-sm font-medium hidden sm:block">
              {t('catalog.sort')}
            </span>
            <button
              onClick={() => setSortBy('pop')}
              className={`${sortBy === 'pop' ? 'bg-emerald-950 text-white shadow-md' : 'text-gray-600 hover:text-emerald-800'} whitespace-nowrap px-4 py-2.5 rounded-xl text-sm font-bold transition-all`}
            >
              {t('catalog.popular')}
            </button>
            <button
              onClick={() => setSortBy('low')}
              className={`${sortBy === 'low' ? 'bg-emerald-950 text-white shadow-md' : 'text-gray-600 hover:text-emerald-800'} whitespace-nowrap px-4 py-2.5 rounded-xl text-sm font-bold transition-all`}
            >
              {t('catalog.low')}
            </button>
            <button
              onClick={() => setSortBy('high')}
              className={`${sortBy === 'high' ? 'bg-emerald-950 text-white shadow-md' : 'text-gray-600 hover:text-emerald-800'} whitespace-nowrap px-4 py-2.5 rounded-xl text-sm font-bold transition-all`}
            >
              {t('catalog.high')}
            </button>
          </div>
        </div>

        {sortedProducts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {sortedProducts.map((product: any) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <p className="rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center font-semibold text-slate-500">
            {t('catalog.empty')}
          </p>
        )}
      </div>
    </section>
  )
}

export default CatalogSection