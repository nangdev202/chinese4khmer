import { useState } from 'react'
import { ExternalLink, ShieldCheck, ShoppingBag, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Product } from '../../types/store'
import { groupProductOptions, optionGroupTranslationKeys } from '../../utils/productOptions'
import { formatPrice } from '../../utils/formatPrice'
import { originalPrice, saleTag } from '../../utils/sale'
import { ProductArt } from '../ui/ProductArt'
import { useLanguage } from '../../i18n'

type ProductDialogProps = {
  product: Product
  playerId: string
  onPlayerIdChange: (playerId: string) => void
  onClose: () => void
  onAdd: (product: Product, playerId?: string, optionId?: string) => void
}

export function ProductDialog({
  product,
  playerId,
  onPlayerIdChange,
  onClose,
  onAdd,
}: ProductDialogProps) {
  const { t, categoryLabel, productDetail, productName } = useLanguage()
  const hasPackages = Boolean(product.options?.length)
  const soldOut = product.availability === 'out_of_stock'
  const optionGroups = groupProductOptions(product.options)
  const [selectedOptionId, setSelectedOptionId] = useState(product.options?.[0]?.id ?? '')
  const selectedOption = product.options?.find((option) => option.id === selectedOptionId)

  function optionGroupLabel(group: string) {
    const key = optionGroupTranslationKeys[group as keyof typeof optionGroupTranslationKeys]
    return key ? t(key) : group
  }

  function addProductToCart() {
    if (hasPackages && !selectedOption) return
    const selectedProduct = selectedOption
      ? { ...product, price: selectedOption.price }
      : product
    onAdd(
      selectedProduct,
      hasPackages ? undefined : playerId.trim() || undefined,
      selectedOption?.id,
    )
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <section
        aria-labelledby="product-dialog-title"
        aria-modal="true"
        className={`product-dialog ${hasPackages ? 'product-dialog-packages' : ''}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button aria-label={t('closeProductDetails')} className="dialog-close" onClick={onClose} type="button">
          <X size={19} />
        </button>
        <ProductArt product={product} />
        <div className="dialog-content">
          <span className="product-category">{categoryLabel(product.category)}</span>
          <h2 id="product-dialog-title">{productName(product)}</h2>
          <Link className="checkout-back-link" onClick={onClose} to={`/products/${encodeURIComponent(product.id)}`}>
            {t('productDetailsTitle')}
          </Link>
          <p>{productDetail(product)}</p>
          {product.sourceUrl && <p className="dialog-delivery-note">{t('ebookSourceNote')}</p>}
          {product.category === 'Top-up' && !hasPackages && (
            <label className="player-id-field">
              {t('playerId')} <span>{t('requiredForDelivery')}</span>
              <input
                onChange={(event) => onPlayerIdChange(event.target.value)}
                placeholder={t('gameIdPlaceholder')}
                value={playerId}
              />
            </label>
          )}
          {hasPackages && (
            <section aria-labelledby="dialog-options-title" className="product-option-groups dialog-package-groups">
              <h2 id="dialog-options-title">{t('choosePackage')}</h2>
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
          {hasPackages && (
            <p className="dialog-delivery-note">{t('deliveryDetailsAtCheckout')}</p>
          )}
          <div className="dialog-price-row">
            <span>{product.sourceUrl ? t('freeListing') : selectedOption?.name ?? t('startingAt')}</span>
            <strong>
              {product.sourceUrl
                ? t('free')
                : selectedOption
                ? formatPrice(selectedOption.price)
                : product.priceLabel?.startsWith('From ')
                  ? t('from', { price: product.priceLabel.slice(5) })
                  : product.priceLabel ?? formatPrice(product.price)}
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
          {product.sourceUrl ? (
            <a className="button button-dark dialog-add" href={product.sourceUrl} rel="noopener noreferrer" target="_blank">
              {t('openEbookSource')} <ExternalLink size={17} />
            </a>
          ) : (
            <>
              <button
                className="button button-dark dialog-add"
                disabled={soldOut || (hasPackages ? !selectedOption : product.category === 'Top-up' && !playerId.trim())}
                onClick={addProductToCart}
                type="button"
              >
                {soldOut ? t('outOfStock') : <>{t('addToCart')} <ShoppingBag size={17} /></>}
              </button>
              {product.availability === 'low_stock' && product.stockLeft !== undefined && (
                <span className="stock-note">{t('onlyLeft', { count: product.stockLeft })}</span>
              )}
              <span className="dialog-secure"><ShieldCheck size={14} /> {t('secureCheckoutKhqr')}</span>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
