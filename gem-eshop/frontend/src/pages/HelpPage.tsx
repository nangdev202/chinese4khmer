import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../app/sessionContext'
import { SupportTicketForm } from '../components/features/SupportTicketForm'
import { AccountPageFrame } from '../components/layout/AccountPageFrame'
import { useLanguage } from '../i18n'

export function HelpPage() {
  const { t } = useLanguage()
  const { customer } = useSession()
  const [sentTicketId, setSentTicketId] = useState<string>()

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
          <h2>{t('contactFormTitle')}</h2>
          <p>{t('contactFormDescription')}</p>
          {sentTicketId ? (
            <div className="form-success" role="status">
              {customer ? t('contactFormSentAccount', { id: sentTicketId }) : t('contactFormSent', { id: sentTicketId })}
              {customer && <> <Link className="panel-link" to={`/account/support/${sentTicketId}`}>{t('viewRequest')}</Link></>}
            </div>
          ) : (
            <SupportTicketForm customer={customer} key={customer?.id ?? 'guest'} onCreated={setSentTicketId} />
          )}
          <p className="panel-muted">{t('supportContactDescription')} <a href="mailto:hello@gemcambo.com">hello@gemcambo.com</a></p>
        </div>
        <Link className="checkout-back-link" to="/">{t('backToStore')}</Link>
      </section>
    </AccountPageFrame>
  )
}
