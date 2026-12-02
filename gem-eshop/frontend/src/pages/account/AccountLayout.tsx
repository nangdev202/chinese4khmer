import { ClipboardList, Heart, LayoutDashboard, LifeBuoy, LogOut, ShieldCheck, Store, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useSession } from '../../app/sessionContext'
import { PanelLayout } from '../../components/panel/PanelLayout'
import { PageLoading } from '../../components/ui/PageLoading'
import { useLanguage } from '../../i18n'

/** /account/*: the signed-in customer's panel. */
export function AccountLayout() {
  const { customer, sessionChecked, logout } = useSession()
  const { language, setLanguage, t } = useLanguage()
  const location = useLocation()

  const gate = !sessionChecked ? (
    <PageLoading inline />
  ) : !customer ? (
    <div className="panel-gate">
      <h1>{t('signInRequiredTitle')}</h1>
      <p>{t('signInRequiredDescription')}</p>
      <Link className="panel-button panel-button-primary" state={{ from: location.pathname + location.search }} to="/login">{t('signIn')}</Link>
    </div>
  ) : undefined

  return (
    <PanelLayout
      footer={
        <>
          {customer?.isAdmin && (
            <Link className="panel-nav-link" to="/admin"><ShieldCheck aria-hidden size={17} /><span>{t('adminPanel')}</span></Link>
          )}
          <Link className="panel-nav-link" to="/"><Store aria-hidden size={17} /><span>{t('backToStore')}</span></Link>
          <div className="panel-user">
            <span className="panel-avatar" aria-hidden="true">{customer?.name.slice(0, 1).toUpperCase() ?? '?'}</span>
            <span><b>{customer?.name ?? t('myAccount')}</b><small>{customer?.email}</small></span>
            <button
              aria-label={t(language === 'en' ? 'switchToKhmer' : 'switchToEnglish')}
              className="panel-icon-button panel-lang"
              onClick={() => setLanguage(language === 'en' ? 'km' : 'en')}
              type="button"
            >
              {language === 'en' ? 'KH' : 'EN'}
            </button>
            {customer && (
              <button aria-label={t('signOut')} className="panel-icon-button" onClick={() => void logout()} title={t('signOut')} type="button">
                <LogOut size={16} />
              </button>
            )}
          </div>
        </>
      }
      gate={gate}
      nav={customer ? [
        { to: '/account', label: t('navOverview'), icon: LayoutDashboard, end: true },
        { to: '/account/orders', label: t('navOrders'), icon: ClipboardList },
        { to: '/account/wishlist', label: t('wishlistTitle'), icon: Heart },
        { to: '/account/support', label: t('navSupport'), icon: LifeBuoy },
        { to: '/account/profile', label: t('navProfile'), icon: UserRound },
      ] : []}
      title={t('myAccount')}
      variant="account"
    />
  )
}
