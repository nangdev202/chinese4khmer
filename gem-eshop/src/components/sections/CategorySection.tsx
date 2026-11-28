import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { categoryItems } from '../../data/products'
import type { Category } from '../../types/store'
import { useLanguage } from '../../useLanguage'

type CategorySectionProps = {
  onCategorySelect: (category: Category | 'All') => void
}

export function CategorySection({ onCategorySelect }: CategorySectionProps) {
  const { t, categoryLabel } = useLanguage()
  return (
    <section className="category-section page-width">
      <div className="section-heading">
        <div>
          <span className="eyebrow section-eyebrow">{t('findFavorite')}</span>
          <h2>{t('whatLookingFor')}</h2>
        </div>
        <button className="text-link" type="button" onClick={() => onCategorySelect('All')}>
          {t('browseEverything')} <ArrowRight size={15} />
        </button>
      </div>
      <div className="category-grid">
        {categoryItems.map(({ name, icon: Icon, count }) => (
          <button
            className={`category-tile tile-${name.toLowerCase().replace(' ', '-')}`}
            key={name}
            onClick={() => onCategorySelect(name)}
            type="button"
          >
            <span className="category-icon"><Icon size={21} /></span>
            <span className="category-copy"><b>{categoryLabel(name)}</b><small>{count} {t('products')}</small></span>
            <ArrowUpRight className="category-arrow" size={17} />
          </button>
        ))}
      </div>
    </section>
  )
}
