import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import type { StoreCustomer } from '../types/store'
import { useLanguage } from '../useLanguage'

type AuthPageProps = {
  mode: 'login' | 'signup'
  onAuthenticated: (customer: StoreCustomer) => void
}

export function AuthPage({ mode, onAuthenticated }: AuthPageProps) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const isSignup = mode === 'signup'

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSignup && password !== confirmation) {
      setError(t('passwordMismatch'))
      return
    }

    onAuthenticated({
      name: isSignup ? name.trim() : email.split('@')[0],
      email: email.trim(),
    })
    navigate('/orders')
  }

  return (
    <AccountPageFrame>
      <section className="account-card auth-card">
        <span className="eyebrow section-eyebrow">{isSignup ? t('createAccountAction') : t('signInAction')}</span>
        <h1>{isSignup ? t('signupTitle') : t('accountLoginTitle')}</h1>
        <p className="account-description">
          {isSignup ? t('signupDescription') : t('accountLoginDescription')}
        </p>
        <form className="account-form" onSubmit={handleSubmit}>
          {isSignup && (
            <label className="form-field">
              <span>{t('fullName')}</span>
              <span className="form-input-wrap">
                <UserRound size={17} />
                <input
                  autoComplete="name"
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
              </span>
            </label>
          )}
          <label className="form-field">
            <span>{t('email')}</span>
            <span className="form-input-wrap">
              <Mail size={17} />
              <input
                autoComplete="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </span>
          </label>
          <label className="form-field">
            <span>{t('password')}</span>
            <span className="form-input-wrap">
              <LockKeyhole size={17} />
              <input
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                minLength={8}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </span>
          </label>
          {isSignup && (
            <label className="form-field">
              <span>{t('confirmPassword')}</span>
              <span className="form-input-wrap">
                <LockKeyhole size={17} />
                <input
                  autoComplete="new-password"
                  minLength={8}
                  onChange={(event) => setConfirmation(event.target.value)}
                  required
                  type="password"
                  value={confirmation}
                />
              </span>
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark account-submit" type="submit">
            {isSignup ? t('createAccountAction') : t('signInAction')} <ArrowRight size={16} />
          </button>
        </form>
        <p className="account-switch">
          {isSignup ? t('haveAccount') : t('noAccount')}{' '}
          <Link to={isSignup ? '/login' : '/signup'}>
            {isSignup ? t('signInLink') : t('signUpLink')}
          </Link>
        </p>
        <p className="demo-notice">{t('demoAccountNotice')}</p>
      </section>
    </AccountPageFrame>
  )
}
