import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import type { StoreCustomer } from '../types/store'
import { useLanguage } from '../useLanguage'
import { apiRequest, ApiRequestError } from '../utils/api'

export type AuthMode = 'login' | 'signup'

type AuthPageProps = {
  mode: AuthMode
  onAuthenticated: (customer: StoreCustomer) => void
}

type AuthFormProps = {
  mode: AuthMode
  onAuthenticated: (customer: StoreCustomer) => void
  onSuccess: () => void
  dialog?: boolean
  onModeChange?: (mode: AuthMode) => void
}

export function AuthForm({
  mode,
  onAuthenticated,
  onSuccess,
  dialog = false,
  onModeChange,
}: AuthFormProps) {
  const { t } = useLanguage()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const isSignup = mode === 'signup'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSignup && password !== confirmation) {
      setError(t('passwordMismatch'))
      return
    }
    setError('')
    try {
      const result = isSignup
        ? await apiRequest<{ user: StoreCustomer }>('/auth/signup', {
            method: 'POST',
            body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
          })
        : await apiRequest<{ user: StoreCustomer }>('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: email.trim(), password }),
          })
      onAuthenticated(result.user)
      onSuccess()
    } catch (requestError) {
      setError(
        requestError instanceof ApiRequestError && [0, 502, 503].includes(requestError.status)
          ? t('apiUnavailable')
          : requestError instanceof Error ? requestError.message : t('accountLoginDescription'),
      )
    }
  }

  return (
    <>
      <form className={`account-form ${dialog ? 'auth-dialog-form' : ''}`} onSubmit={handleSubmit}>
        {isSignup && (
          <label className="form-field">
            <span>{t('fullName')}</span>
            <span className="form-input-wrap">
              <UserRound size={17} />
              <input
                autoComplete="name"
                onChange={(event) => setName(event.target.value)}
                placeholder={t('fullNamePlaceholder')}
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
              placeholder={t('authEmailPlaceholder')}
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
              placeholder={t(isSignup ? 'newPasswordPlaceholder' : 'passwordPlaceholder')}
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
                placeholder={t('confirmPasswordPlaceholder')}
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
      {dialog ? (
        <p className="auth-dialog-switch">
          {isSignup ? t('haveAccount') : t('noAccount')}{' '}
          <button
            onClick={() => onModeChange?.(isSignup ? 'login' : 'signup')}
            type="button"
          >
            {isSignup ? t('signInLink') : t('signUpLink')}
          </button>
        </p>
      ) : (
        <>
          <p className="account-switch">
            {isSignup ? t('haveAccount') : t('noAccount')}{' '}
            <Link to={isSignup ? '/login' : '/signup'}>
              {isSignup ? t('signInLink') : t('signUpLink')}
            </Link>
          </p>
          <p className="demo-notice">{t('demoAccountNotice')}</p>
        </>
      )}
    </>
  )
}

export function AuthPage({ mode, onAuthenticated }: AuthPageProps) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const isSignup = mode === 'signup'

  return (
    <AccountPageFrame>
      <section className="account-card auth-card">
        <span className="eyebrow section-eyebrow">{isSignup ? t('createAccountAction') : t('signInAction')}</span>
        <h1>{isSignup ? t('signupTitle') : t('accountLoginTitle')}</h1>
        <p className="account-description">
          {isSignup ? t('signupDescription') : t('accountLoginDescription')}
        </p>
        <AuthForm
          mode={mode}
          onAuthenticated={onAuthenticated}
          onSuccess={() => navigate('/orders')}
        />
      </section>
    </AccountPageFrame>
  )
}
