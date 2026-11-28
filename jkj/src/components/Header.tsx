import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { usePreferences } from '../context/preferences'

const Header: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const { language, currency, setLanguage, setCurrency, t } = usePreferences()

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
      <div className="max-w-[1180px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full border-[3px] border-[#1491a1] border-r-transparent rotate-[-12deg] flex items-center justify-center">
            <span className="-rotate-[-12deg] text-[#1491a1] font-black text-sm">J</span>
          </div>
          <span className="font-black text-[21px] tracking-tight text-slate-950">JKJ</span>
        </Link>
        <div className="hidden md:flex items-center gap-3 ml-auto mr-4">
          <Link to="/catalog" className="text-slate-600 hover:text-slate-950 font-bold px-3 py-2 transition-colors">
            {t('nav.catalog')}
          </Link>
          <Link to="/how" className="text-slate-600 hover:text-slate-950 font-bold px-3 py-2 transition-colors">
            {t('nav.how')}
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-full border border-slate-200 bg-white p-1" aria-label="Language">
            <button type="button" aria-label="English" aria-pressed={language === 'en'} onClick={() => setLanguage('en')} className={`rounded-full px-2.5 py-1.5 text-xs font-extrabold transition-colors ${language === 'en' ? 'bg-[#08283e] text-white' : 'text-slate-500 hover:text-slate-900'}`}>EN</button>
            <button type="button" aria-label="Khmer" aria-pressed={language === 'kh'} onClick={() => setLanguage('kh')} className={`rounded-full px-2.5 py-1.5 text-xs font-extrabold transition-colors ${language === 'kh' ? 'bg-[#08283e] text-white' : 'text-slate-500 hover:text-slate-900'}`}>ខ្មែរ</button>
          </div>
          <div className="flex items-center rounded-full border border-slate-200 bg-white p-1" aria-label="Currency">
            <button type="button" aria-label="US dollars" aria-pressed={currency === 'USD'} onClick={() => setCurrency('USD')} className={`rounded-full px-2.5 py-1.5 text-xs font-extrabold transition-colors ${currency === 'USD' ? 'bg-emerald-700 text-white' : 'text-slate-500 hover:text-slate-900'}`}>$<span className="hidden sm:inline"> USD</span></button>
            <button type="button" aria-label="Cambodian riel" aria-pressed={currency === 'KHR'} onClick={() => setCurrency('KHR')} className={`rounded-full px-2.5 py-1.5 text-xs font-extrabold transition-colors ${currency === 'KHR' ? 'bg-emerald-700 text-white' : 'text-slate-500 hover:text-slate-900'}`}>៛<span className="hidden sm:inline"> KHR</span></button>
          </div>
          <Link to="/cart" className="hidden sm:flex items-center gap-3 bg-[#08283e] text-white px-5 h-12 rounded-full font-bold shadow-[0_10px_28px_rgba(8,40,62,.18)]">
            {t('nav.cart')}
            <span className="text-lg">🛒</span>
            <span className="w-6 h-6 rounded-full bg-sky-500 text-white text-xs font-black flex items-center justify-center">0</span>
          </Link>
          <button
            className="md:hidden text-gray-600 hover:text-primary"
            onClick={() => setIsMenuOpen(true)}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </div>
      {/* Mobile menu */}
      {isMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 w-full max-w-md shadow-2xl border border-gray-100">
            <div className="flex items-center justify-between mb-8">
              <Link to="/" className="flex items-center gap-2 text-2xl font-bold text-slate-950">
                <span className="font-black">JKJ</span>
              </Link>
              <button
                className="text-gray-400 hover:text-primary"
                onClick={() => setIsMenuOpen(false)}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <nav className="space-y-3">
              <Link to="/" className="block px-4 py-3 text-lg font-medium text-primary bg-primary/5 rounded-xl border border-primary/10">
                {t('nav.home')}
              </Link>
              <Link to="/catalog" className="block px-4 py-3 text-lg font-medium text-gray-700 hover:text-primary hover:bg-gray-50 rounded-xl transition-colors">
                {t('nav.catalog')}
              </Link>
              <Link to="/how" className="block px-4 py-3 text-lg font-medium text-gray-700 hover:text-primary hover:bg-gray-50 rounded-xl transition-colors">
                {t('nav.how')}
              </Link>
              <Link to="/faq" className="block px-4 py-3 text-lg font-medium text-gray-700 hover:text-primary hover:bg-gray-50 rounded-xl transition-colors">
                {t('nav.faq')}
              </Link>
            </nav>
          </div>
        </div>
      )}
    </header>
  )
}

export default Header