import { ArrowRight, Ticket } from 'lucide-react'
import type { FormEvent } from 'react'
import { useLanguage } from '../../useLanguage'

type NewsletterSignupProps = {
  onSubscribe: () => void
}

export function NewsletterSignup({ onSubscribe }: NewsletterSignupProps) {
  const { t } = useLanguage()
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubscribe()
  }

  return (
    <section className="newsletter page-width">
      <div className="newsletter-icon"><Ticket size={21} /></div>
      <div>
        <span className="eyebrow">{t('goodDeals')}</span>
        <h2>{t('inboxHeading')}</h2>
        <p>{t('inboxDescription')}</p>
      </div>
      <form className="newsletter-form" onSubmit={handleSubmit}>
        <input aria-label={t('emailAddress')} placeholder={t('emailPlaceholder')} type="email" required />
        <button type="submit">{t('keepPosted')} <ArrowRight size={15} /></button>
      </form>
    </section>
  )
}
