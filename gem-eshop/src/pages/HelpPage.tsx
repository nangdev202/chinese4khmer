import { Link } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import { useLanguage } from '../useLanguage'

export function HelpPage() {
  const { t } = useLanguage()
  return (
    <AccountPageFrame>
      <section className="account-card help-card">
        <span className="eyebrow section-eyebrow">{t('helpTitle')}</span>
        <h1>{t('helpTitle')}</h1>
        <p className="account-description">{t('helpDescription')}</p>
        <div className="help-faq-list">
          <article><h2>{t('faqPaymentQuestion')}</h2><p>{t('faqPaymentAnswer')}</p></article>
          <article><h2>{t('faqDeliveryQuestion')}</h2><p>{t('faqDeliveryAnswer')}</p></article>
          <article><h2>{t('faqOrdersQuestion')}</h2><p>{t('faqOrdersAnswer')}</p></article>
          <article><h2>{t('faqProfileQuestion')}</h2><p>{t('faqProfileAnswer')}</p></article>
          <article><h2>{t('faqPaymentStatusQuestion')}</h2><p>{t('faqPaymentStatusAnswer')}</p></article>
        </div>
        <div className="help-contact">
          <h2>{t('contactSupport')}</h2>
          <p>{t('supportContactDescription')}</p>
          <a href="mailto:hello@gemcambo.com">hello@gemcambo.com</a>
        </div>
        <Link className="checkout-back-link" to="/">{t('backToStore')}</Link>
      </section>
    </AccountPageFrame>
  )
}
