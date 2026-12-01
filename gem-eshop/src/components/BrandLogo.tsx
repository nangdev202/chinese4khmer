import { useLanguage } from '../useLanguage'
import { Link } from 'react-router-dom'

export function BrandLogo() {
  const { t } = useLanguage()
  return (
    <Link
      aria-label={t('brandHome')}
      className="brand"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      to="/"
    >
      <img alt="" aria-hidden="true" className="brand-gem" src="/gemcambo-icon.svg" />
      <span className="brand-wordmark">
        <span>GEM</span>
        <span>Cambo</span>
      </span>
    </Link>
  )
}
