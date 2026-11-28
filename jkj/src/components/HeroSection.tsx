import React from 'react'
import { Link } from 'react-router-dom'
import { usePreferences } from '../context/preferences'

const HeroSection: React.FC = () => {
  const { t } = usePreferences()
  return (
    <section className="relative min-h-[760px] flex items-start justify-center px-5 sm:px-8 pt-32 pb-16 overflow-hidden bg-[#f7fafb]">
      <div className="relative z-10 w-full max-w-[1180px] mx-auto text-center">
        <div className="fade-in-up">
          <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#fffaf5] text-[#bc6518] text-sm font-bold mb-8 border border-orange-200 shadow-[0_8px_24px_rgba(249,115,22,.08)]">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
            {t('hero.badge')}
          </div>
          <h1 className="max-w-4xl mx-auto text-5xl sm:text-6xl lg:text-[68px] font-black leading-[1.02] tracking-[-0.045em] mb-7">
            <span className="text-[#083956]">{t('hero.title1')}</span>
            <br />
            <span className="bg-gradient-to-r from-[#1491a1] via-[#0f8d82] to-[#5a9f3c] bg-clip-text text-transparent">{t('hero.title2')}</span>
          </h1>
          <p className="text-[#64748b] text-lg md:text-xl max-w-3xl mx-auto mb-10 leading-relaxed">
            {t('hero.description')}
            <br className="hidden sm:block" /> {t('hero.payment')}
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link
              to="/catalog"
              className="bg-[#08283e] text-white px-8 py-4 rounded-2xl font-bold text-lg shadow-[0_16px_35px_rgba(8,40,62,.18)] hover:-translate-y-1 transition-all"
            >
              {t('hero.catalog')}
            </Link>
            <Link to="/how" className="border border-slate-200 bg-white text-slate-800 px-8 py-4 rounded-2xl font-bold text-lg shadow-sm hover:border-slate-300 transition-all">
              {t('hero.subscribe')}
            </Link>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-left">
          {[
            ['⚡', t('benefit.price')],
            ['✦', t('benefit.tools')],
            ['☎', t('benefit.support')],
            ['✔', t('benefit.guarantee')],
          ].map(([icon, label]) => (
            <div key={label} className="h-24 flex items-center gap-4 px-7 rounded-3xl border border-slate-100 bg-white shadow-[0_10px_30px_rgba(15,23,42,.035)]">
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-sky-50 text-slate-800 flex items-center justify-center text-xl">
                {icon}
              </div>
              <span className="font-bold text-slate-800">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default HeroSection