import { useEffect, useState } from 'react'
import { Heart, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState } from '../../components/panel/PanelState'
import { PageLoading } from '../../components/ui/PageLoading'
import { ProductArt } from '../../components/ui/ProductArt'
import type { Product } from '../../types/store'
import { useLanguage } from '../../i18n'
import { wishlistApi } from '../../api'
import { formatPrice } from '../../utils/formatPrice'

export function AccountWishlistPage() {
  const { t, categoryLabel, productDetail, productName } = useLanguage()
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    wishlistApi.list()
      .then((result) => setProducts(result))
      .catch((requestError: unknown) => setError(
        requestError instanceof Error ? requestError.message : 'Unable to load wishlist',
      ))
      .finally(() => setLoading(false))
  }, [])

  async function remove(productId: string) {
    setError('')
    try {
      await wishlistApi.remove(productId)
      setProducts((current) => current.filter((product) => product.id !== productId))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to remove product')
    }
  }

  return (
    <>
      <PanelHeader
        actions={!loading && !error ? <span className="panel-muted">{t('wishlistItemsCount', { count: products.length })}</span> : undefined}
        description={t('wishlistDescription')}
        title={t('wishlistTitle')}
      />
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <PageLoading inline />
      ) : products.length ? (
        <div className="account-wishlist-grid">
          {products.map((product) => (
            <article className="wishlist-product panel-card" key={product.id}>
              <Link to={`/products/${encodeURIComponent(product.id)}`}>
                <ProductArt product={product} />
                <h2>{productName(product)}</h2>
              </Link>
              <span className="product-category">{categoryLabel(product.category)}</span>
              <p className="wishlist-product-detail">{productDetail(product)}</p>
              <strong>{formatPrice(product.price)}</strong>
              <button className="panel-button" onClick={() => void remove(product.id)} type="button">
                <Trash2 size={15} aria-hidden="true" /> {t('removeFromWishlist')}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState icon={<Heart size={20} />} title={t('wishlistEmpty')}>
          <Link className="panel-button panel-button-primary" to="/">{t('startShopping')}</Link>
        </EmptyState>
      )}
    </>
  )
}
