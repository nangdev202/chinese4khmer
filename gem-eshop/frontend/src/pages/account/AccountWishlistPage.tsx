import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, Heart, ShoppingBag, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCartContext } from '../../app/cartContext'
import { useFavorites } from '../../app/favoritesContext'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState } from '../../components/panel/PanelState'
import { PageLoading } from '../../components/ui/PageLoading'
import { ProductArt } from '../../components/ui/ProductArt'
import type { Product } from '../../types/store'
import { useLanguage } from '../../i18n'
import { wishlistApi } from '../../api'
import { formatPrice } from '../../utils/formatPrice'
import { originalPrice } from '../../utils/sale'

/** A product can go straight into the cart only when it needs no package or game ID choice. */
function addsDirectly(product: Product) {
  return !product.sourceUrl && !product.options?.length && product.category !== 'Top-up'
}

export function AccountWishlistPage() {
  const { t, categoryLabel, productDetail, productName } = useLanguage()
  const favorites = useFavorites()
  const cart = useCartContext()
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set())

  useEffect(() => {
    wishlistApi.list()
      .then((result) => setProducts(result))
      .catch((requestError: unknown) => setError(
        requestError instanceof Error ? requestError.message : 'Unable to load wishlist',
      ))
      .finally(() => setLoading(false))
  }, [])

  // Hearts toggled elsewhere (e.g. another tab of the store) drop out of this list too.
  const shown = useMemo(
    () => favorites.ready ? products.filter((product) => favorites.isFavorite(product.id)) : products,
    [favorites, products],
  )
  const directProducts = shown.filter((product) => addsDirectly(product) && product.availability !== 'out_of_stock')
  const inCart = new Set(cart.items.map((item) => item.product.id))

  async function remove(product: Product) {
    setError('')
    try {
      await favorites.toggle(product)
      setProducts((current) => current.filter((item) => item.id !== product.id))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to remove product')
    }
  }

  function addToCart(items: Product[]) {
    for (const product of items) cart.add(product)
    setAdded((current) => new Set([...current, ...items.map((product) => product.id)]))
  }

  return (
    <>
      <PanelHeader
        actions={!loading && !error && shown.length > 0 ? (
          <>
            <span className="panel-muted">{t('wishlistItemsCount', { count: shown.length })}</span>
            {directProducts.length > 1 && (
              <button className="panel-button" onClick={() => addToCart(directProducts)} type="button">
                <ShoppingBag size={14} aria-hidden="true" /> {t('addAllToCart', { count: directProducts.length })}
              </button>
            )}
            {cart.items.length > 0 && (
              <Link className="panel-button panel-button-primary" to="/checkout">
                {t('goToCheckout', { count: cart.items.length })} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </>
        ) : undefined}
        description={t('wishlistDescription')}
        title={t('wishlistTitle')}
      />
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <PageLoading inline />
      ) : shown.length ? (
        <div className="account-wishlist-grid">
          {shown.map((product) => {
            const was = originalPrice(product)
            const soldOut = product.availability === 'out_of_stock'
            const justAdded = added.has(product.id) || inCart.has(product.id)
            return (
              <article className={`wishlist-product panel-card${soldOut ? ' is-sold-out' : ''}`} key={product.id}>
                <Link to={`/products/${encodeURIComponent(product.id)}`}>
                  <ProductArt product={product} />
                  <h2>{productName(product)}</h2>
                </Link>
                <span className="product-category">{categoryLabel(product.category)}</span>
                <p className="wishlist-product-detail">{productDetail(product)}</p>
                <strong className={was !== undefined ? 'wishlist-price is-sale' : 'wishlist-price'}>
                  {product.priceLabel === 'Free' ? t('free') : formatPrice(product.price)}
                  {was !== undefined && <s>{formatPrice(was)}</s>}
                  {soldOut && <small>{t('soldOut')}</small>}
                </strong>
                <div className="wishlist-product-actions">
                  {soldOut ? (
                    <button className="panel-button" disabled type="button">{t('outOfStock')}</button>
                  ) : addsDirectly(product) ? (
                    <button className="panel-button panel-button-primary" disabled={justAdded} onClick={() => addToCart([product])} type="button">
                      {justAdded ? <><Check size={14} aria-hidden="true" /> {t('inCart')}</> : <><ShoppingBag size={14} aria-hidden="true" /> {t('addToCart')}</>}
                    </button>
                  ) : (
                    <Link className="panel-button panel-button-primary" to={`/products/${encodeURIComponent(product.id)}`}>
                      {product.sourceUrl ? t('viewDetails') : t('chooseOptions')} <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                  <button aria-label={`${t('removeFromWishlist')}: ${productName(product)}`} className="panel-icon-button" onClick={() => void remove(product)} title={t('removeFromWishlist')} type="button">
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <EmptyState icon={<Heart size={20} />} title={t('wishlistEmpty')}>
          <p>{t('favoritesEmptyHint')}</p>
          <Link className="panel-button panel-button-primary" to="/">{t('startShopping')}</Link>
        </EmptyState>
      )}
    </>
  )
}
