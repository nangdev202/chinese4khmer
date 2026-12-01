import { CircleHelp } from 'lucide-react'
import type { Category } from '../types/store'
import { BrandLogo } from './BrandLogo'
import { useLanguage } from '../useLanguage'
import { Link } from 'react-router-dom'

type StoreFooterProps = {
  onCategorySelect: (category: Category) => void
}

export function StoreFooter({ onCategorySelect }: StoreFooterProps) {
  const { t } = useLanguage()
  return (
    <footer className="site-footer">
      <div className="page-width footer-main">
        <div className="footer-brand">
          <BrandLogo />
          <p>{t('footerDescription')}</p>
          <span className="footer-location">{t('madeWithCare')} <span>♥</span></span>
        </div>
        <div className="footer-column">
          <b>{t('explore')}</b>
          <a href="#catalogue" onClick={() => onCategorySelect('Top-up')}>{t('gameTopups')}</a>
          <a href="#catalogue" onClick={() => onCategorySelect('Games')}>{t('categoryGames')}</a>
          <a href="#catalogue" onClick={() => onCategorySelect('Gift cards')}>{t('categoryGiftCards')}</a>
          <a href="#catalogue" onClick={() => onCategorySelect('Software')}>{t('categorySoftware')}</a>
        </div>
        <div className="footer-column">
          <b>{t('needHelp')}</b>
          <a href="#how-it-works">{t('howItWorks')}</a>
          <a href="#how-it-works">{t('paymentHelp')}</a>
          <a href="mailto:hello@gemcambo.com">{t('contactSupport')}</a>
          <Link to="/orders">{t('orderHistory')}</Link>
          <Link to="/profile">{t('profileTitle')}</Link>
          <Link to="/wishlist">{t('wishlistTitle')}</Link>
          <Link to="/help">{t('faqs')} <CircleHelp size={13} /></Link>
          <Link to="/admin">{t('adminTitle')}</Link>
        </div>
        <div className="footer-payment">
          <b>{t('simpleCheckout')}</b>
          <span className="khqr-mark">KH<span>QR</span></span>
          <small>{t('scanPay')}</small>
        </div>
      </div>
      <div className="page-width footer-bottom">
        <span>© 2025 GEMCambo. {t('madeForCambodia')}</span>
        <div>
          <a href="#how-it-works">{t('privacy')}</a>
          <a href="#how-it-works">{t('terms')}</a>
        </div>
      </div>
    </footer>
  )
}
