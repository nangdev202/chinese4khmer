import { ArrowRight, Check, ShoppingBag, Smartphone } from 'lucide-react'
import { useLanguage } from '../../useLanguage'

export function HowItWorksSection() {
  const { t } = useLanguage()
  return (
    <section className="how-section" id="how-it-works">
      <div className="page-width how-inner">
        <div className="how-intro">
          <span className="eyebrow section-eyebrow">{t('easySteps')}</span>
          <h2>{t('lessWaiting')}<br /><span>{t('moreDoing')}</span></h2>
          <p>{t('howDescription')}</p>
        </div>
        <div className="how-steps">
          <div className="how-step">
            <span className="step-number">01</span>
            <span className="step-icon"><ShoppingBag size={20} /></span>
            <h3>{t('choose')}</h3>
            <p>{t('chooseDescription')}</p>
          </div>
          <span className="step-connector"><ArrowRight size={17} /></span>
          <div className="how-step">
            <span className="step-number">02</span>
            <span className="step-icon step-icon-purple"><Smartphone size={20} /></span>
            <h3>{t('scanKhqr')}</h3>
            <p>{t('scanDescription')}</p>
          </div>
          <span className="step-connector"><ArrowRight size={17} /></span>
          <div className="how-step">
            <span className="step-number">03</span>
            <span className="step-icon step-icon-green"><Check size={20} /></span>
            <h3>{t('enjoy')}</h3>
            <p>{t('enjoyDescription')}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
