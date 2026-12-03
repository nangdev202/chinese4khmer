import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ExternalLink, Share2, ShieldCheck, ShoppingBag } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AccountPageFrame } from '../components/layout/AccountPageFrame'
import { CartDrawer } from '../components/features/CartDrawer'
import { PageLoading } from '../components/ui/PageLoading'
import { ProductArt } from '../components/ui/ProductArt'
import type { CartItem, Product } from '../types/store'
import { useLanguage } from '../i18n'
import { catalogApi } from '../api'
import { FavoriteButton } from '../components/features/FavoriteButton'
import { RecentlyViewedSection } from '../components/sections/RecentlyViewedSection'
import { recordProductView } from '../hooks/useRecentlyViewed'
import { savedGameId, splitGameId } from '../utils/savedGameIds'
import { formatPrice } from '../utils/formatPrice'
import { originalPrice, saleTag } from '../utils/sale'
import { groupProductOptions, optionGroupTranslationKeys } from '../utils/productOptions'

type ProductDetailPageProps = {
  cartItems: CartItem[]
  onAddToCart: (product: Product, playerId?: string, optionId?: string) => void
  onRemoveFromCart: (index: number) => void
}

export function ProductDetailPage({ cartItems, onAddToCart, onRemoveFromCart }: ProductDetailPageProps) {
  const { productId } = useParams()
  const navigate = useNavigate()
  const { t, productName, productDetail, categoryLabel } = useLanguage()
  const [product, setProduct] = useState<Product | null>(null)
  const [playerId, setPlayerId] = useState('')
  const [zoneId, setZoneId] = useState('')
  const [selectedOptionId, setSelectedOptionId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cartOpen, setCartOpen] = useState(false)

  useEffect(() => {
    if (!productId) return
    let active = true
    catalogApi.getProduct(productId)
      .then((result) => {
        if (active) {
          setProduct(result)
          setSelectedOptionId(result.options?.[0]?.id ?? '')
          recordProductView(result)
          // Pre-fill IDs used before for this game; clear any left over from the previous product.
          const saved = splitGameId(result.category === 'Top-up' ? savedGameId(result.id) : undefined)
          setPlayerId(saved.playerId)
          setZoneId(saved.zoneId)
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load product')
      })
    return () => {
      active = false
    }
  }, [productId])

  async function shareProduct() {
    if (!product) return
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({ title: productName(product), url })
        return
      }
      await navigator.clipboard.writeText(url)
      setNotice(t('linkCopied'))
    } catch (shareError) {
      // Closing the share sheet is not an error worth showing.
      if ((shareError as { name?: string }).name !== 'AbortError') setNotice(url)
    }
  }

  function optionGroupLabel(group: string) {
    const key = optionGroupTranslationKeys[group as keyof typeof optionGroupTranslationKeys]
    return key ? t(key) : group
  }

  function addProductToCart() {
    if (!product) return
    const selectedOption = product.options?.find((option) => option.id === selectedOptionId)
    if (product.options?.length && !selectedOption) return
    const accountId = product.id === 'mlbb-kh'
      ? playerId.trim() && zoneId.trim()
        ? `${playerId.trim()}(${zoneId.trim()})`
        : ''
      : playerId.trim()
    onAddToCart(
      selectedOption ? { ...product, price: selectedOption.price } : product,
      accountId || undefined,
      selectedOption?.id,
    )
    setNotice(t('productAdded', { name: productName(product) }))
    setCartOpen(true)
  }

  const selectedOption = product?.options?.find((option) => option.id === selectedOptionId)
  const optionGroups = groupProductOptions(product?.options)
  const canAddToCart = !product?.options?.length || Boolean(selectedOption)
  const soldOut = product?.availability === 'out_of_stock'

  if (!product && !error) {
    return <PageLoading />
  }

  return (
    <AccountPageFrame>
      <section className="product-detail-page page-width">
        <div className="product-detail-toolbar">
          <Link className="checkout-back-link" to="/"><ArrowLeft size={15} /> {t('backToStore')}</Link>
          {!product?.sourceUrl && (
            <button className="button button-light product-detail-cart-button" onClick={() => setCartOpen(true)} type="button">
              <ShoppingBag size={16} /> {t('cart')} ({cartItems.length})
            </button>
          )}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {product && (
          <article className="account-card product-detail-card">
            <div className="product-detail-art"><ProductArt product={product} /></div>
            <div className="product-detail-copy">
              <span className="eyebrow section-eyebrow">{categoryLabel(product.category)}</span>
              <h1>{productName(product)}</h1>
              <p>{productDetail(product)}</p>
              <div className="product-detail-summary">
                {product.sourceUrl ? (
                  <span><Check size={15} />{t('ebookSourceNote')}</span>
                ) : (
                  <>
                    <span><Check size={15} />{t('topupDeliveryNote')}</span>
                    <span><ShieldCheck size={15} />{t('secureCheckoutKhqr')}</span>
                  </>
                )}
              </div>
              {optionGroups.length > 0 && (
                <section className="product-option-groups" aria-labelledby="product-options-title">
                  <h2 id="product-options-title">{t('choosePackage')}</h2>
                  {optionGroups.map(({ group, options }) => (
                    <fieldset className="product-option-group" key={group}>
                      <legend>{optionGroupLabel(group)}</legend>
                      <div className="product-option-grid">
                        {options.map((option) => (
                          <button
                            aria-pressed={selectedOptionId === option.id}
                            className={`product-option ${selectedOptionId === option.id ? 'product-option-selected' : ''}`}
                            key={option.id}
                            onClick={() => setSelectedOptionId(option.id)}
                            type="button"
                          >
                            <span>{option.name}</span>
                            <strong>
                              {formatPrice(option.price)}
                              {option.compareAtPrice !== undefined && option.compareAtPrice > option.price && (
                                <s className="product-price-was">{formatPrice(option.compareAtPrice)}</s>
                              )}
                            </strong>
                          </button>
                        ))}
                      </div>
                      {group === 'First top-up bonus' && (
                        <p className="product-option-note">{t('firstTopupNote')}</p>
                      )}
                    </fieldset>
                  ))}
                </section>
              )}
              {product.category === 'Top-up' && (
                <section className="product-account-fields" aria-label={t('deliveryDetails')}>
                  <label className="form-field">
                    <span>{t('playerId')} <small>{t('requiredForDelivery')}</small></span>
                    <input
                      autoComplete="off"
                      className="plain-form-input"
                      onChange={(event) => setPlayerId(event.target.value)}
                      placeholder={t('gameIdPlaceholder')}
                      value={playerId}
                    />
                  </label>
                  {product.id === 'mlbb-kh' && (
                    <>
                      <label className="form-field">
                        <span>{t('zoneId')} <small>{t('requiredForDelivery')}</small></span>
                        <input
                          autoComplete="off"
                          className="plain-form-input"
                          onChange={(event) => setZoneId(event.target.value)}
                          placeholder={t('zoneIdPlaceholder')}
                          value={zoneId}
                        />
                      </label>
                      <p className="product-account-help">{t('mobileLegendsIdHelp')}</p>
                    </>
                  )}
                </section>
              )}
              <div className="product-detail-price-row">
                <span>{product.sourceUrl ? t('freeListing') : selectedOption?.name ?? t('startingAt')}</span>
                <strong>
                  {product.sourceUrl ? t('free') : formatPrice(selectedOption?.price ?? product.price)}
                  {!product.sourceUrl && originalPrice(product, selectedOption?.id) !== undefined && (
                    <s className="product-price-was">{formatPrice(originalPrice(product, selectedOption?.id)!)}</s>
                  )}
                </strong>
              </div>
              {product.sale && saleTag(product.sale) && (
                <p className="product-sale-note">
                  <b>{saleTag(product.sale)}</b> {product.sale.name}
                  {product.sale.endsAt && <> · {t('saleEnds', { date: new Date(product.sale.endsAt).toLocaleDateString() })}</>}
                </p>
              )}
              <div className="product-detail-actions">
                {product.sourceUrl ? (
                  <a className="button button-dark" href={product.sourceUrl} rel="noopener noreferrer" target="_blank">
                    {t('openEbookSource')} <ExternalLink size={16} />
                  </a>
                ) : (
                  <button
                    className="button button-dark"
                    disabled={!canAddToCart || soldOut}
                    onClick={addProductToCart}
                    type="button"
                  >
                    {soldOut ? t('outOfStock') : <>{t('addToCart')} <ShoppingBag size={16} /></>}
                  </button>
                )}
                <FavoriteButton
                  onChange={(saved) => setNotice(saved ? t('wishlistSaved') : t('favoriteRemoved'))}
                  onError={setError}
                  product={product}
                  variant="button"
                />
                <button aria-label={t('shareProduct')} className="button button-light product-share-button" onClick={() => void shareProduct()} title={t('shareProduct')} type="button">
                  <Share2 size={16} />
                </button>
              </div>
              {!canAddToCart && !soldOut && (
                <p className="product-detail-validation" role="status">{t('selectPackageToContinue')}</p>
              )}
              {product.availability === 'low_stock' && product.stockLeft !== undefined && (
                <p className="stock-note" role="status">{t('onlyLeft', { count: product.stockLeft })}</p>
              )}
              {notice && <p className="form-success" role="status">{notice}</p>}
            </div>
          </article>
        )}
        <RecentlyViewedSection
          className="recently-viewed-inline"
          excludeId={product?.id}
          onSelect={(item) => navigate(`/products/${encodeURIComponent(item.id)}`)}
        />
        {cartOpen && (
          <CartDrawer
            items={cartItems}
            onBrowse={() => {
              setCartOpen(false)
              navigate('/')
            }}
            onCheckout={() => {
              setCartOpen(false)
              navigate('/checkout')
            }}
            onClose={() => setCartOpen(false)}
            onRemove={onRemoveFromCart}
          />
        )}
      </section>
    </AccountPageFrame>
  )
}
