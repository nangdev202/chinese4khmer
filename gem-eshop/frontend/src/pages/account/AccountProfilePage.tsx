import { useState } from 'react'
import type { FormEvent } from 'react'
import { KeyRound, Send, UserRound } from 'lucide-react'
import { authApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useLanguage } from '../../i18n'

function ProfileForm() {
  const { customer, setCustomer } = useSession()
  const { t } = useLanguage()
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [street, setStreet] = useState(customer?.street ?? '')
  const [city, setCity] = useState(customer?.city ?? '')
  const [postalCode, setPostalCode] = useState(customer?.postalCode ?? '')
  const [country, setCountry] = useState(customer?.country ?? '')
  const [notice, setNotice] = useState('')
  const { pending, error, run } = useAction()

  async function save(event: FormEvent) {
    event.preventDefault()
    setNotice('')
    const user = await run(() => authApi.updateProfile({ name: name.trim(), email: email.trim(), phone: phone.trim(), street: street.trim(), city: city.trim(), postalCode: postalCode.trim(), country: country.trim() }))
    if (user) {
      setCustomer(user)
      setNotice(t('profileSaved'))
    }
  }

  return (
    <form className="panel-form" onSubmit={(event) => void save(event)}>
      <label className="panel-field"><span>{t('fullName')}</span>
        <input autoComplete="name" className="panel-input" maxLength={100} onChange={(event) => setName(event.target.value)} required value={name} />
      </label>
      <label className="panel-field"><span>{t('email')}</span>
        <input autoComplete="email" className="panel-input" maxLength={254} onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
      </label>
      <label className="panel-field"><span>{t('street')}</span>
        <input autoComplete="street" className="panel-input" maxLength={100} onChange={(event) => setStreet(event.target.value)} value={street} />
      </label>
      <label className="panel-field"><span>{t('city')}</span>
        <input autoComplete="city" className="panel-input" maxLength={50} onChange={(event) => setCity(event.target.value)} value={city} />
      </label>
      <label className="panel-field"><span>{t('postalCode')}</span>
        <input autoComplete="postal-code" className="panel-input" maxLength={20} onChange={(event) => setPostalCode(event.target.value)} value={postalCode} />
      </label>
      <label className="panel-field"><span>{t('country')}</span>
        <input autoComplete="country" className="panel-input" maxLength={50} onChange={(event) => setCountry(event.target.value)} value={country} />
      </label>
      <label className="panel-field"><span>{t('phone')}</span>
        <input autoComplete="tel" className="panel-input" maxLength={50} onChange={(event) => setPhone(event.target.value)} value={phone} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      <button className="panel-button panel-button-primary" disabled={pending} type="submit">{t('saveProfile')}</button>
    </form>
  )
}

function PasswordForm() {
  const { t } = useLanguage()
  const security = useAsync(() => authApi.security(), 'security')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [notice, setNotice] = useState('')
  const { pending, error, setError, run } = useAction()
  const hasPassword = security.data?.hasPassword ?? true

  async function submit(event: FormEvent) {
    event.preventDefault()
    setNotice('')
    if (next !== confirm) {
      setError(t('passwordsDoNotMatch'))
      return
    }
    if (await run(() => authApi.changePassword(next, hasPassword ? current : undefined).then(() => true))) {
      setCurrent('')
      setNext('')
      setConfirm('')
      setNotice(t('passwordChanged'))
      security.reload()
    }
  }

  return (
    <form className="panel-form" onSubmit={(event) => void submit(event)}>
      {security.data?.telegramLinked && (
        <p className="panel-hint"><Send size={14} aria-hidden="true" /> {t('telegramLinked')}{!hasPassword && ` · ${t('passwordTelegramHint')}`}</p>
      )}
      {hasPassword && (
        <label className="panel-field"><span>{t('currentPassword')}</span>
          <input autoComplete="current-password" className="panel-input" onChange={(event) => setCurrent(event.target.value)} required type="password" value={current} />
        </label>
      )}
      <div className="panel-field-row">
        <label className="panel-field"><span>{t('newPassword')}</span>
          <input autoComplete="new-password" className="panel-input" minLength={8} onChange={(event) => setNext(event.target.value)} placeholder={t('passwordMinLength')} required type="password" value={next} />
        </label>
        <label className="panel-field"><span>{t('confirmPassword')}</span>
          <input autoComplete="new-password" className="panel-input" minLength={8} onChange={(event) => setConfirm(event.target.value)} required type="password" value={confirm} />
        </label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      <button className="panel-button panel-button-primary" disabled={pending} type="submit">{hasPassword ? t('changePassword') : t('setPassword')}</button>
    </form>
  )
}

export function AccountProfilePage() {
  const { customer } = useSession()
  const { t } = useLanguage()

  return (
    <>
      <PanelHeader description={t('profileDescription')} title={t('navProfile')} />
      <div className="panel-grid-2">
        <section className="panel-card">
          <h2><UserRound size={16} aria-hidden="true" /> {t('personalInformation')}</h2>
          <p className="panel-muted">{t('accountType')}: {customer?.isAdmin ? t('administrator') : t('customerAccount')}</p>
          {customer && <ProfileForm key={customer.id} />}
        </section>
        <section className="panel-card">
          <h2><KeyRound size={16} aria-hidden="true" /> {t('securityTitle')}</h2>
          <PasswordForm />
        </section>
      </div>
    </>
  )
}
