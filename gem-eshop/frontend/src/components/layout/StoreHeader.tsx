import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Heart,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrandLogo } from '../ui/BrandLogo'
import type { Category, StoreCustomer } from '../../types/store'
import { useLanguage } from '../../i18n'
import { ApiRequestError } from '../../api'
import { useStoreSettings } from '../../hooks/useStoreSettings'
import { useFavorites } from '../../app/favoritesContext'

type StoreHeaderProps = {
  cartCount: number
  query: string
  onCategorySelect: (category: Category | 'All') => void
  onCartOpen: () => void
  customer: StoreCustomer | null
  onLogin: () => void
  onLogout: () => Promise<void>
  onSearch: (query: string) => void
}

export function StoreHeader({
  cartCount,
  query,
  onCategorySelect,
  onCartOpen,
  customer,
  onLogin,
  onLogout,
  onSearch,
}: StoreHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [logoutPending, setLogoutPending] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const { language, setLanguage, t } = useLanguage()
  const favorites = useFavorites()
  const storeSettings = useStoreSettings()

  async function handleLogout() {
    if (logoutPending) return
    setLogoutPending(true)
    setLogoutError('')
    try {
      await onLogout()
      setAccountMenuOpen(false)
      setMenuOpen(false)
    } catch (error) {
      setLogoutError(
        error instanceof ApiRequestError && [0, 502, 503].includes(error.status)
          ? t('apiUnavailable')
          : t('logoutFailed'),
      )
    } finally {
      setLogoutPending(false)
    }
  }

  useEffect(() => {
    if (!accountMenuOpen) return

    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false)
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false)
        accountMenuRef.current?.querySelector('button')?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [accountMenuOpen])

  function selectCategory(category: Category) {
    onCategorySelect(category)
    setMenuOpen(false)
  }

  return (
    <>
      <div className="announcement">
        <span><Sparkles size={13} /> {storeSettings?.announcement?.[language] || t('announcement')}</span>
        <a href="#how-it-works">{t('learnHow')} <ArrowRight size={13} /></a>
      </div>
      <header className="site-header">
        <div className="header-main page-width">
          <button
            aria-label={t('toggleNavigation')}
            className="mobile-menu-button"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <BrandLogo />
          <nav className={`main-nav ${menuOpen ? 'main-nav-open' : ''}`} aria-label={t('mainNavigation')}>
            <button type="button" onClick={() => selectCategory('Top-up')}>{t('navTopup')}</button>
            <button type="button" onClick={() => selectCategory('Games')}>{t('navGames')}</button>
            <button type="button" onClick={() => selectCategory('Gift cards')}>{t('navGiftCards')}</button>
            <button type="button" onClick={() => selectCategory('Software')}>{t('navSoftware')}</button>
            <button type="button" onClick={() => selectCategory('eBook')}>{t('navEbook')}</button>
            <button
              className="mobile-nav-account"
              onClick={() => {
                setMenuOpen(false)
                onLogin()
              }}
              type="button"
            >
              {customer ? (
                <span>{customer.name}</span>
              ) : (
                <span>{t('signIn')}</span>
              )}
            </button>
            {customer && (
              <div className="mobile-nav-account-links">
                <Link className="mobile-nav-account-link" to="/account">{t('myAccount')}</Link>
                {customer.isAdmin && <Link className="mobile-nav-account-link" to="/admin">{t('adminPanel')}</Link>}
                <Link className="mobile-nav-account-link" to="/account/orders">{t('orderHistory')}</Link>
                <Link className="mobile-nav-account-link" to="/account/wishlist">{t('wishlistTitle')}</Link>
                <Link className="mobile-nav-account-link" to="/help">{t('accountInfo')}</Link>
                {logoutError && <p className="form-error" role="alert">{logoutError}</p>}
                <button
                  className="mobile-nav-account-link"
                  disabled={logoutPending}
                  onClick={() => void handleLogout()}
                  type="button"
                >
                  {logoutPending ? t('signingOut') : t('signOut')}
                </button>
              </div>
            )}
          </nav>
          <label className="search-box">
            <Search size={17} />
            <input
              aria-label={t('searchProducts')}
              onChange={(event) => onSearch(event.target.value)}
              onFocus={() => setMenuOpen(false)}
              placeholder={t('searchPlaceholder')}
              value={query}
            />
            <kbd>⌘ K</kbd>
          </label>
          <div className="header-actions">
            <button
              aria-label={t(language === 'en' ? 'switchToKhmer' : 'switchToEnglish')}
              className="language-toggle"
              onClick={() => setLanguage(language === 'en' ? 'km' : 'en')}
              type="button"
            >
              {language === 'en' ? 'KH' : 'EN'}
            </button>
            <Link
              aria-label={t('openFavorites', { count: favorites.count })}
              className={`header-favorites${favorites.count ? ' has-items' : ''}`}
              state={customer ? undefined : { from: '/account/wishlist' }}
              title={t('wishlistTitle')}
              to={customer ? '/account/wishlist' : '/login'}
            >
              <Heart size={18} fill={favorites.count ? 'currentColor' : 'none'} />
              {favorites.count > 0 && <b>{favorites.count}</b>}
            </Link>
            <button
              aria-label={t('openCart', { count: cartCount })}
              className="cart-button"
              onClick={onCartOpen}
              type="button"
            >
              <ShoppingBag size={18} />
              <span>{t('cart')}</span>
              <b>{cartCount}</b>
            </button>
            <div className="header-account" ref={accountMenuRef}>
              <button
                aria-controls={customer ? 'header-account-menu' : undefined}
                aria-expanded={customer ? accountMenuOpen : undefined}
                aria-label={customer ? `${t('accountMenuLabel')}: ${customer.name}` : t('signIn')}
                className={`login-button ${customer ? 'login-button-authenticated' : ''}`}
                type="button"
                onClick={() => {
                  if (customer) setAccountMenuOpen((open) => !open)
                  else onLogin()
                }}
              >
                {customer ? (
                  <>
                    <span className="header-account-avatar" aria-hidden="true">
                      <UserRound size={15} />
                    </span>
                    <span className="header-account-name">{customer.name}</span>
                    <ChevronDown className="header-account-chevron" size={14} aria-hidden="true" />
                  </>
                ) : (
                  t('signIn')
                )}
              </button>
              {customer && accountMenuOpen && (
                <nav
                  aria-label={t('accountMenuLabel')}
                  className="header-account-menu"
                  id="header-account-menu"
                >
                  <div className="header-account-menu-heading">
                    <span>{t('signedInAs')}</span>
                    <strong>{customer.name}</strong>
                  </div>
                  <Link className="header-account-menu-item" onClick={() => setAccountMenuOpen(false)} to="/account">
                    <Settings size={16} aria-hidden="true" />
                    <span>{t('myAccount')}</span>
                  </Link>
                  {customer.isAdmin && (
                    <Link className="header-account-menu-item" onClick={() => setAccountMenuOpen(false)} to="/admin">
                      <ShieldCheck size={16} aria-hidden="true" />
                      <span>{t('adminPanel')}</span>
                    </Link>
                  )}
                  <Link className="header-account-menu-item" onClick={() => setAccountMenuOpen(false)} to="/account/orders">
                    <ClipboardList size={16} aria-hidden="true" />
                    <span>{t('orderHistory')}</span>
                  </Link>
                  <Link className="header-account-menu-item" onClick={() => setAccountMenuOpen(false)} to="/account/wishlist">
                    <Heart size={16} aria-hidden="true" />
                    <span>{t('wishlistTitle')}</span>
                  </Link>
                  <Link className="header-account-menu-item" onClick={() => setAccountMenuOpen(false)} to="/help">
                    <CircleHelp size={16} aria-hidden="true" />
                    <span>{t('accountInfo')}</span>
                  </Link>
                  {logoutError && <p className="form-error" role="alert">{logoutError}</p>}
                  <button
                    className="header-account-menu-item header-account-menu-action"
                    disabled={logoutPending}
                    onClick={() => void handleLogout()}
                    type="button"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span>{logoutPending ? t('signingOut') : t('signOut')}</span>
                  </button>
                </nav>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  )
}
