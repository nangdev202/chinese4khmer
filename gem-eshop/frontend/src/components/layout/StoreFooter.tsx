import { BookOpen, CircleHelp, Heart, MapPin, QrCode } from 'lucide-react'
import type { Category } from '../../types/store'
import { BrandLogo } from '../ui/BrandLogo'
import { useLanguage } from '../../i18n'
import { Link } from 'react-router-dom'
import khqrLogo from '/images/KHQR_Logo.png?url'

type StoreFooterProps = {
  onCategorySelect: (category: Category) => void
}

const currentYear = new Date().getFullYear()

export function StoreFooter({ onCategorySelect }: StoreFooterProps) {
  const { t } = useLanguage()
  return (
    <footer className="site-footer">
      <div className="page-width footer-main">
        <div className="footer-brand">
          <BrandLogo />
          <p>{t('footerDescription')}</p>
          <span className="footer-location">
            <MapPin aria-hidden="true" size={14} />
            {t('madeWithCare')}
            <Heart aria-hidden="true" className="footer-heart" fill="currentColor" size={12} />
          </span>
        </div>
        <div className="footer-column">
          <b>{t('explore')}</b>
          <a href="#catalogue" onClick={() => onCategorySelect('Top-up')}>{t('gameTopups')}</a>
          <a href="#catalogue" onClick={() => onCategorySelect('Games')}>{t('categoryGames')}</a>
          <a href="#catalogue" onClick={() => onCategorySelect('Gift cards')}>{t('categoryGiftCards')}</a>
          <a href="#catalogue" onClick={() => onCategorySelect('Software')}>{t('categorySoftware')}</a>
          <a href="#catalogue" onClick={() => onCategorySelect('eBook')}><BookOpen size={14} /> {t('categoryEbook')}</a>
        </div>
        <div className="footer-column">
          <b>{t('needHelp')}</b>
          <a href="#how-it-works">{t('howItWorks')}</a>
          <a href="#how-it-works">{t('paymentHelp')}</a>
          <a href="mailto:hello@gemcambo.com">{t('contactSupport')}</a>
          <Link to="/account/orders">{t('orderHistory')}</Link>
          <Link to="/help">{t('faqs')} <CircleHelp size={13} /></Link>
        </div>
        <div className="footer-payment">
          <b>{t('simpleCheckout')}</b>
          <a
            aria-label={t('bakongOfficial')}
            className="khqr-mark footer-khqr-link"
            href="https://bakong.nbc.gov.kh/en/"
            rel="noopener noreferrer"
            target="_blank"
          >
            <QrCode aria-hidden="true" size={24} />
            <img src={khqrLogo} alt="" width={64} height={24} />
          </a>
          <small>{t('scanPay')}</small>
        </div>
      </div>
      <div className="page-width footer-bottom">
        <span>© {currentYear} GEMCambo. {t('madeForCambodia')}</span>
        <div>
          <a href="#how-it-works">{t('privacy')}</a>
          <a href="#how-it-works">{t('terms')}</a>
        </div>
      </div>
    </footer>
  )
}
