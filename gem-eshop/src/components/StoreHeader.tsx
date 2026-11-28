import { useState } from 'react'
import {
  ArrowRight,
  Menu,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import type { Category } from '../types/store'
import { useLanguage } from '../useLanguage'

type StoreHeaderProps = {
  cartCount: number
  query: string
  onCategorySelect: (category: Category | 'All') => void
  onCartOpen: () => void
  onLogin: () => void
  onSearch: (query: string) => void
}

export function StoreHeader({
  cartCount,
  query,
  onCategorySelect,
  onCartOpen,
  onLogin,
  onSearch,
}: StoreHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { language, setLanguage, t } = useLanguage()

  function selectCategory(category: Category) {
    onCategorySelect(category)
    setMenuOpen(false)
  }

  return (
    <>
      <div className="announcement">
        <span><Sparkles size={13} /> {t('announcement')}</span>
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
            <button
              className="mobile-nav-account"
              onClick={() => {
                setMenuOpen(false)
                onLogin()
              }}
              type="button"
            >
              {t('signIn')}
            </button>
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
            <button className="login-button" type="button" onClick={onLogin}>{t('signIn')}</button>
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
          </div>
        </div>
      </header>
    </>
  )
}
