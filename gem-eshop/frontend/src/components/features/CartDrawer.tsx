import { ArrowRight, ShieldCheck, ShoppingBag, Trash2, X } from 'lucide-react'
import type { CartItem } from '../../types/store'
import { formatPrice } from '../../utils/formatPrice'
import { cartItemPrice } from '../../utils/productOptions'
import { ProductArt } from '../ui/ProductArt'
import { useLanguage } from '../../i18n'

type CartDrawerProps = {
  items: CartItem[]
  onClose: () => void
  onRemove: (index: number) => void
  onBrowse: () => void
  onCheckout: () => void
}

export function CartDrawer({
  items,
  onClose,
  onRemove,
  onBrowse,
  onCheckout,
}: CartDrawerProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const total = items.reduce((sum, item) => sum + cartItemPrice(item), 0)

  return (
    <div className="modal-backdrop cart-backdrop" onClick={onClose} role="presentation">
      <aside
        aria-label={t('shoppingCart')}
        aria-modal="true"
        className="cart-drawer"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="cart-drawer-header">
          <div>
            <span className="eyebrow section-eyebrow">{t('yourBag')}</span>
            <h2>{t('yourCart')} <span>({items.length})</span></h2>
          </div>
          <button aria-label={t('closeCart')} className="dialog-close" onClick={onClose} type="button">
            <X size={19} />
          </button>
        </div>
        {items.length ? (
          <>
            <div className="cart-items">
              {items.map((item, index) => (
                <div className="cart-item" key={`${item.product.id}-${index}`}>
                  <ProductArt compact product={item.product} />
                  <div className="cart-item-info">
                    <b>{productName(item.product)}</b>
                    {item.optionName && <span>{item.optionName}</span>}
                    <span>
                      {item.playerId
                        ? `${t('playerId')}: ${item.playerId}`
                        : item.product.category === 'Top-up'
                          ? t('deliveryDetailsAtCheckout')
                          : categoryLabel(item.product.category)}
                    </span>
                    <strong>{formatPrice(cartItemPrice(item))}</strong>
                  </div>
                  <button
                    aria-label={t('removeProduct', { name: productName(item.product) })}
                    className="remove-item"
                    onClick={() => onRemove(index)}
                    type="button"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
            <div className="cart-summary">
              <div><span>{t('subtotal')}</span><b>{formatPrice(total)}</b></div>
              <small>{t('taxesAtCheckout')}</small>
              <button className="button button-dark" onClick={onCheckout} type="button">
                {t('continueCheckout')} <ArrowRight size={16} />
              </button>
              <span className="cart-safe"><ShieldCheck size={14} /> {t('secureCheckout')}</span>
            </div>
          </>
        ) : (
          <div className="cart-empty">
            <span className="empty-bag"><ShoppingBag size={24} /></span>
            <h3>{t('emptyCartTitle')}</h3>
            <p>{t('emptyCartDescription')}</p>
            <button className="button button-dark" onClick={onBrowse} type="button">
              {t('exploreProductsButton')} <ArrowRight size={15} />
            </button>
          </div>
        )}
      </aside>
    </div>
  )
}
