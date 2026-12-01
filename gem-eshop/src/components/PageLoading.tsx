import { useLanguage } from '../useLanguage'

type PageLoadingProps = {
  inline?: boolean
}

export function PageLoading({ inline = false }: PageLoadingProps) {
  const { t } = useLanguage()

  return (
    <div
      aria-busy="true"
      className={`page-loading${inline ? ' page-loading-inline' : ''}`}
      role="status"
    >
      <span className="page-loading-mark">
        <img alt="" src="/gemcambo-icon.svg" />
      </span>
      <span className="page-loading-copy">{t('loading')}</span>
      <span aria-hidden="true" className="page-loading-dots">
        <i />
        <i />
        <i />
      </span>
    </div>
  )
}
