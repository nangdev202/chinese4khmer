import { ArrowDown, ArrowRight, CreditCard, Gift, Headphones, ShieldCheck, Zap } from 'lucide-react'
import { useLanguage } from '../../useLanguage'

type StoreHeroProps = {
  onExplore: () => void
}

export function StoreHero({ onExplore }: StoreHeroProps) {
  const { t } = useLanguage()
  return (
    <>
      <section className="hero-section page-width">
        <div className="hero-copy">
          <div className="hero-brand">
            <img alt="GEM Cambo" src="/images/gemcambo-logo.svg" />
          </div>
          <span className="eyebrow"><span className="live-dot" /> {t('heroEyebrow')}</span>
          <h1>{t('heroTitle')}<br /><span>{t('heroTitleAccent')}</span></h1>
          <p>{t('heroDescription')}</p>
          <div className="hero-actions">
            <button className="button button-dark" onClick={onExplore} type="button">
              {t('exploreProducts')} <ArrowRight size={16} />
            </button>
            <a className="hero-text-link" href="#how-it-works">{t('howItWorks')} <ArrowDown size={15} /></a>
          </div>
          <div className="hero-proof">
            <div className="proof-avatars"><span>✦</span><span>KH</span><span>✓</span></div>
            <span><strong>10,000+</strong> {t('happyCustomers')}</span>
            <i />
            <span className="proof-stars">★★★★★</span>
            <span>4.9/5</span>
          </div>
        </div>
        <div className="hero-visual" aria-label={t('heroVisualLabel')}>
          <div className="hero-glow" />
          <div className="hero-note note-top"><Zap size={15} fill="currentColor" /> {t('deliveredSeconds')}</div>
          <div className="hero-stack">
            <div className="stack-card stack-back">
              <span className="stack-kicker">{t('playYourWay')}</span>
              <div className="stack-orb">✦</div>
              <span className="stack-label">{t('gameOn')}</span>
            </div>
            <div className="stack-card stack-front">
              <div className="stack-topline"><span className="stack-dot" /> {t('digitalGiftCard')}</div>
              <div className="stack-gift-icon"><Gift size={37} /></div>
              <span className="stack-card-label">{t('giftCardLineFirst')}<br />{t('giftCardLineSecond')}</span>
              <span className="stack-card-bottom">G E M C A M B O <span>›</span></span>
            </div>
            <div className="float-token token-one">ML</div>
            <div className="float-token token-two"><span>G</span></div>
            <div className="float-token token-three">R</div>
          </div>
          <div className="hero-note note-bottom"><ShieldCheck size={17} /> {t('secureKhqr')}</div>
          <span className="visual-decoration deco-cross">✳</span>
          <span className="visual-decoration deco-star">✦</span>
        </div>
      </section>
      <section className="trust-strip page-width" aria-label={t('storeBenefits')}>
        <div><span className="trust-icon"><Zap size={17} /></span><span><b>{t('instantDelivery')}</b><small>{t('mostOrdersSeconds')}</small></span></div>
        <div><span className="trust-icon"><ShieldCheck size={18} /></span><span><b>{t('safeSecure')}</b><small>{t('protectedPayments')}</small></span></div>
        <div><span className="trust-icon"><CreditCard size={17} /></span><span><b>{t('payKhqr')}</b><small>{t('anyCambodianBank')}</small></span></div>
        <div><span className="trust-icon"><Headphones size={18} /></span><span><b>{t('hereToHelp')}</b><small>{t('friendlySupport')}</small></span></div>
      </section>
    </>
  )
}
