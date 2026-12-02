import { Link } from 'react-router-dom'
import { AccountPageFrame } from '../components/layout/AccountPageFrame'
import { useLanguage } from '../i18n'

export function NotFoundPage() {
  const { t } = useLanguage()
  return (
    <AccountPageFrame>
      <section className="account-card utility-empty">
        <h1>{t('notFoundTitle')}</h1>
        <p>{t('notFoundDescription')}</p>
        <Link className="button button-dark" to="/">{t('backToStore')}</Link>
      </section>
    </AccountPageFrame>
  )
}
