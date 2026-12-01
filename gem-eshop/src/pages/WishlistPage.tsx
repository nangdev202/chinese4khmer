import { useEffect, useState } from 'react'
import { Heart, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import { PageLoading } from '../components/PageLoading'
import { ProductArt } from '../components/ProductArt'
import type { Product } from '../types/store'
import { useLanguage } from '../useLanguage'
import { apiRequest } from '../utils/api'
import { formatPrice } from '../utils/formatPrice'

export function WishlistPage() {
  const { t, categoryLabel, productDetail, productName } = useLanguage()
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiRequest<{ products: Product[] }>('/wishlist')
      .then(({ products: result }) => setProducts(result))
      .catch((requestError: unknown) => setError(
        requestError instanceof Error ? requestError.message : 'Unable to load wishlist',
      ))
      .finally(() => setLoading(false))
  }, [])

  async function remove(productId: string) {
    setError('')
    try {
      await apiRequest(`/wishlist/${encodeURIComponent(productId)}`, { method: 'DELETE' })
      setProducts((current) => current.filter((product) => product.id !== productId))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to remove product')
    }
  }

  return (
    <AccountPageFrame>
      <section className="orders-page page-width">
        <div className="orders-heading">
          <div>
            <span className="eyebrow section-eyebrow"><Heart size={14} /> {t('wishlistTitle')}</span>
            <h1>{t('wishlistTitle')}</h1>
            <p>{t('wishlistDescription')}</p>
          </div>
          {!loading && !error && <span className="wishlist-count">{t('wishlistItemsCount', { count: products.length })}</span>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {loading ? (
          <PageLoading inline />
        ) : products.length ? (
          <div className="catalogue-grid">
            {products.map((product) => (
              <article className="wishlist-product account-card" key={product.id}>
                <Link to={`/products/${encodeURIComponent(product.id)}`}>
                  <ProductArt product={product} />
                  <h2>{productName(product)}</h2>
                </Link>
                <span className="product-category">{categoryLabel(product.category)}</span>
                <p className="wishlist-product-detail">{productDetail(product)}</p>
                <strong>{formatPrice(product.price)}</strong>
                <button className="button button-light" onClick={() => void remove(product.id)} type="button">
                  <Trash2 size={15} /> {t('removeFromWishlist')}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="account-card utility-empty">
            <h2>{t('wishlistEmpty')}</h2>
            <Link className="button button-dark" to="/">{t('startShopping')}</Link>
          </div>
        )}
      </section>
    </AccountPageFrame>
  )
}
