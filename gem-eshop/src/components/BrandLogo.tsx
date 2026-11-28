import { useLanguage } from '../useLanguage'

export function BrandLogo() {
  const { t } = useLanguage()
  return (
    <a className="brand" href="#" aria-label={t('brandHome')}>
      <svg aria-hidden="true" className="brand-gem" focusable="false" viewBox="0 0 72 72">
        <path d="m8 20 12-15h36l13 15-30 47Z" fill="#b9dd61" />
        <path d="M8 20h61L36 67Z" fill="#eaf7bd" fillOpacity=".72" />
        <path d="m20 5-12 15h18l8-15Zm36 0 13 15H49L42 5Z" fill="#fff" fillOpacity=".55" />
        <path d="m26 20 10 47 10-47-10-15Z" fill="#fff" fillOpacity=".25" />
      </svg>
      <span className="brand-wordmark">
        <span>GEM</span>
        <span>Cambo</span>
      </span>
    </a>
  )
}
