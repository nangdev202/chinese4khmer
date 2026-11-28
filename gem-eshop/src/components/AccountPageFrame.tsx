import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BrandLogo } from './BrandLogo'
import { useLanguage } from '../useLanguage'

export function AccountPageFrame({ children }: { children: ReactNode }) {
  const { language, setLanguage, t } = useLanguage()

  return (
    <div className="site-shell account-shell">
      <header className="site-header">
        <div className="page-width account-header-inner">
          <BrandLogo />
          <div className="account-header-actions">
            <Link className="account-header-link" to="/orders">{t('orderHistory')}</Link>
            <button
              aria-label={t(language === 'en' ? 'switchToKhmer' : 'switchToEnglish')}
              className="language-toggle"
              onClick={() => setLanguage(language === 'en' ? 'km' : 'en')}
              type="button"
            >
              {language === 'en' ? 'KH' : 'EN'}
            </button>
          </div>
        </div>
      </header>
      <main className="account-main">{children}</main>
      <footer className="account-footer">
        © 2025 GEMCambo. {t('madeForCambodia')}
      </footer>
    </div>
  )
}
