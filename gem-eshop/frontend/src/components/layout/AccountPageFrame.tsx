import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BrandLogo } from '../ui/BrandLogo'
import { SiteLayout } from './SiteLayout'
import { useLanguage } from '../../i18n'

export function AccountPageFrame({ children }: { children: ReactNode }) {
  const { language, setLanguage, t } = useLanguage()

  return (
    <SiteLayout
      className="account-shell"
      footer={<footer className="account-footer">© 2025 GEMCambo. {t('madeForCambodia')}</footer>}
      header={
        <header className="site-header">
          <div className="page-width account-header-inner">
            <BrandLogo />
            <div className="account-header-actions">
              <Link className="account-header-link" to="/account/orders">{t('orderHistory')}</Link>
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
      }
      mainClassName="account-main"
    >
      {children}
    </SiteLayout>
  )
}
