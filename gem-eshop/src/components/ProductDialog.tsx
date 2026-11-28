import { ShieldCheck, ShoppingBag, X } from 'lucide-react'
import type { Product } from '../types/store'
import { formatPrice } from '../utils/formatPrice'
import { ProductArt } from './ProductArt'
import { useLanguage } from '../useLanguage'

type ProductDialogProps = {
  product: Product
  playerId: string
  onPlayerIdChange: (playerId: string) => void
  onClose: () => void
  onAdd: (product: Product) => void
}

export function ProductDialog({
  product,
  playerId,
  onPlayerIdChange,
  onClose,
  onAdd,
}: ProductDialogProps) {
  const { t, categoryLabel, productDetail, productName } = useLanguage()
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <section
        aria-labelledby="product-dialog-title"
        aria-modal="true"
        className="product-dialog"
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
          <p>{productDetail(product)}</p>
          {product.category === 'Top-up' && (
            <label className="player-id-field">
              {t('playerId')} <span>{t('requiredForDelivery')}</span>
              <input
                onChange={(event) => onPlayerIdChange(event.target.value)}
                placeholder={t('gameIdPlaceholder')}
                value={playerId}
              />
            </label>
          )}
          <div className="dialog-price-row">
            <span>{t('startingAt')}</span>
            <strong>
              {product.priceLabel?.startsWith('From ')
                ? t('from', { price: product.priceLabel.slice(5) })
                : product.priceLabel ?? formatPrice(product.price)}
            </strong>
          </div>
          <button
            className="button button-dark dialog-add"
            disabled={product.category === 'Top-up' && !playerId.trim()}
            onClick={() => onAdd(product)}
            type="button"
          >
            {t('addToCart')} <ShoppingBag size={17} />
          </button>
          <span className="dialog-secure"><ShieldCheck size={14} /> {t('secureCheckoutKhqr')}</span>
        </div>
      </section>
    </div>
  )
}
