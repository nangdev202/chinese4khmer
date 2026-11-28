import React from 'react'
import { usePreferences } from '../context/preferences'

const currentYear = new Date().getFullYear()

const Footer: React.FC = () => {
  const { t } = usePreferences()
  return (
    <footer className="bg-slate-950 text-white py-20">
      <div className="max-w-[1180px] mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-16 mb-12">
          <div className="col-span-1 sm:col-span-2">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-9 h-9 rounded-full border-[3px] border-[#1491a1] border-r-transparent rotate-[-12deg] flex items-center justify-center">
                <span className="-rotate-[-12deg] text-[#1491a1] font-black text-sm">J</span>
              </div>
              <span className="font-black text-[21px] tracking-tight text-white">JKJ</span>
            </div>
            <p className="text-slate-500 text-sm leading-relaxed">
              {t('footer.description')}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-4">{t('footer.products')}</h4>
            <ul className="space-y-2 text-slate-500 text-sm">
              <li><a href="/catalog" className="hover:text-primary transition-colors">{t('nav.catalog')}</a></li>
              <li><a href="/how" className="hover:text-primary transition-colors">{t('nav.how')}</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-4">{t('footer.company')}</h4>
            <ul className="space-y-2 text-slate-500 text-sm">
              <li><a href="#" className="hover:text-primary transition-colors">{t('footer.about')}</a></li>
              <li><a href="#" className="hover:text-primary transition-colors">{t('footer.careers')}</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-4">{t('footer.legal')}</h4>
            <ul className="space-y-2 text-slate-500 text-sm">
              <li><a href="#" className="hover:text-primary transition-colors">{t('footer.terms')}</a></li>
              <li><a href="#" className="hover:text-primary transition-colors">{t('footer.privacy')}</a></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-slate-500 text-sm">© {currentYear} JKJ. {t('footer.rights')}</p>
          <div className="flex items-center gap-6">
            <a href="#" className="text-slate-500 hover:text-primary transition-colors"
              ><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253a5.75 5.75 0 01-1.798 10.182m1.798 3.046a5.75 5.75 0 01-3.493-.681m2.094 2.9a5.75 5.75 0 011.557-3.271M9.5 15.75h3.707m-3.707 2a2.75 2.75 0 100-5.5H5.25a2.75 2.75 0 000 5.5h3.707m-5.05-8.238a5.75 5.75 0 01-.14-.166M12 6.874a5.75 5.75 0 10-11.5 0m11.5 0a5.75 5.75 0 0011.5 0" />
              </svg></a>
            <a href="#" className="text-slate-500 hover:text-primary transition-colors"
              ><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg></a>
            <a href="#" className="text-slate-500 hover:text-primary transition-colors"
              ><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg></a>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default Footer