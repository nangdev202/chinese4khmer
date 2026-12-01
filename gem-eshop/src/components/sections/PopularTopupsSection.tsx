import { ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react'
import type { Category, Product } from '../../types/store'
import { useLanguage } from '../../useLanguage'
import { ProductIcon } from '../ProductIcon'
import { formatPrice } from '../../utils/formatPrice'

type PopularTopupsSectionProps = {
  products: Product[]
  onProductSelect: (product: Product) => void
  onCategorySelect: (category: Category) => void
}

export function PopularTopupsSection({
  products,
  onProductSelect,
  onCategorySelect,
}: PopularTopupsSectionProps) {
  const { t, productName } = useLanguage()
  const topups = products.filter((product) => product.category === 'Top-up')
  const popularTopups = topups.slice(0, 10)
  return (
    <section className="topup-section page-width">
      <div className="section-heading">
        <div>
          <span className="eyebrow section-eyebrow community-favorites-eyebrow">
            <Sparkles aria-hidden="true" size={14} />
            {t('communityFavorites')}
          </span>
          <h2>{t('popularTopups')}<span className="heading-period">.</span></h2>
          <p className="section-subtitle">{t('nextWin')}</p>
        </div>
        <button className="text-link" type="button" onClick={() => onCategorySelect('Top-up')}>
          {t('seeAllTopups')} <ArrowRight size={15} />
        </button>
      </div>
      <div aria-label={t('popularTopups')} className="topup-ticker" role="region">
        <div className="topup-ticker-track">
          {[false, true].map((duplicate) => (
            <div
              aria-hidden={duplicate || undefined}
              className="topup-ticker-group"
              key={duplicate ? 'duplicate' : 'primary'}
            >
              {popularTopups.map((product) => {
                const price = product.priceLabel?.startsWith('From ')
                  ? t('from', { price: product.priceLabel.slice(5) })
                  : product.priceLabel ?? formatPrice(product.price)

                return (
                  <button
                    aria-label={`${productName(product)}: ${price}`}
                    className="topup-ticker-item"
                    key={product.id}
                    onClick={() => onProductSelect(product)}
                    tabIndex={duplicate ? -1 : undefined}
                    type="button"
                  >
                    <span className={`topup-ticker-icon ${product.art}`}>
                      <ProductIcon compact product={product} />
                    </span>
                    <span className="topup-ticker-copy">
                      <strong>{productName(product)}</strong>
                      <small>{price}</small>
                    </span>
                    <ArrowUpRight aria-hidden="true" size={16} />
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
