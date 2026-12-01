import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Mail, Send, UserRound, X } from 'lucide-react'
import { AuthForm } from '../pages/AuthPage'
import type { AuthMode } from '../pages/AuthPage'
import type { StoreCustomer } from '../types/store'
import { useLanguage } from '../useLanguage'
import { API_BASE_URL, apiRequest, ApiRequestError } from '../utils/api'

type AuthDialogProps = {
  onAuthenticated: (customer: StoreCustomer) => void
  onClose: () => void
  initialStep?: 'options' | 'telegram-email'
  initialError?: string
}

export function AuthDialog({
  onAuthenticated,
  onClose,
  initialStep = 'options',
  initialError = '',
}: AuthDialogProps) {
  const { t } = useLanguage()
  const [step, setStep] = useState<'options' | 'email' | 'telegram-email'>(initialStep)
  const [mode, setMode] = useState<AuthMode>('login')
  const [telegramStatus, setTelegramStatus] = useState<
    'loading' | 'ready' | 'not-configured' | 'unavailable'
  >('loading')
  const [telegramEmail, setTelegramEmail] = useState('')
  const [telegramError, setTelegramError] = useState(initialError)
  const [telegramSubmitting, setTelegramSubmitting] = useState(false)
  const isSignup = mode === 'signup'
  const title = step === 'options'
    ? t('signInAction')
    : step === 'telegram-email'
      ? t('telegramEmailTitle')
      : isSignup ? t('signupTitle') : t('continueWithEmail')
  const description = step === 'options'
    ? t('authDialogSubtitle')
    : step === 'telegram-email'
      ? t('telegramEmailDescription')
      : isSignup ? t('signupDescription') : t('accountLoginDescription')

  useEffect(() => {
    let active = true
    apiRequest<{ configured: boolean }>('/auth/telegram/config')
      .then(({ configured }) => {
        if (active) setTelegramStatus(configured ? 'ready' : 'not-configured')
      })
      .catch(() => {
        if (active) setTelegramStatus('unavailable')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  async function completeTelegramRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setTelegramError('')
    setTelegramSubmitting(true)
    try {
      const result = await apiRequest<{ user: StoreCustomer }>('/auth/telegram/complete', {
        method: 'POST',
        body: JSON.stringify({ email: telegramEmail.trim() }),
      })
      onAuthenticated(result.user)
      onClose()
    } catch (requestError) {
      setTelegramError(
        requestError instanceof ApiRequestError && requestError.status === 409
          ? t('telegramEmailConflict')
          : requestError instanceof ApiRequestError && [0, 502, 503].includes(requestError.status)
            ? t('apiUnavailable')
            : requestError instanceof Error ? requestError.message : t('telegramLoginFailed'),
      )
    } finally {
      setTelegramSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop auth-dialog-backdrop" onClick={onClose} role="presentation">
      <section
        aria-labelledby="auth-dialog-title"
        aria-modal="true"
        className="auth-dialog"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button
          aria-label={t('closeAuthDialog')}
          className="dialog-close auth-dialog-close"
          onClick={onClose}
          type="button"
        >
          <X size={19} />
        </button>
        <header className="auth-dialog-header">
          {step !== 'options' && (
            <button
              aria-label={t('authBack')}
              className="auth-dialog-back"
              onClick={() => {
                setTelegramError('')
                setStep('options')
              }}
              type="button"
            >
              <ArrowLeft size={17} />
            </button>
          )}
          <span className="auth-dialog-avatar" aria-hidden="true"><UserRound size={20} /></span>
          <div>
            <h2 id="auth-dialog-title">{title}</h2>
            <p>{description}</p>
          </div>
        </header>
        {step === 'options' ? (
          <div className="auth-dialog-options">
            <button
              aria-busy={telegramStatus === 'loading'}
              className="button button-light auth-dialog-continue"
              disabled={telegramStatus !== 'ready'}
              onClick={() => window.location.assign(`${API_BASE_URL}/api/auth/telegram/start`)}
              type="button"
            >
              <Send size={18} />
              {t('continueWithTelegram')}
            </button>
            {telegramStatus === 'not-configured' && (
              <p className="auth-dialog-note">{t('telegramSetupRequired')}</p>
            )}
            {telegramStatus === 'unavailable' && (
              <p className="auth-dialog-note">{t('apiUnavailable')}</p>
            )}
            <button
              className="button button-light auth-dialog-continue"
              onClick={() => setStep('email')}
              type="button"
            >
              <Mail size={18} />
              {t('continueWithEmail')}
            </button>
            <p className="auth-dialog-note">{t('authEmailPasswordNote')}</p>
            {telegramError && <p className="form-error" role="alert">{telegramError}</p>}
            <p className="auth-dialog-switch">
              {t('noAccount')}{' '}
              <button
                onClick={() => {
                  setMode('signup')
                  setStep('email')
                }}
                type="button"
              >
                {t('signUpLink')}
              </button>
            </p>
          </div>
        ) : step === 'telegram-email' ? (
          <form className="account-form auth-dialog-form" onSubmit={completeTelegramRegistration}>
            <label className="form-field">
            <span>{t('email')}</span>
            <span className="form-input-wrap">
              <Mail size={17} />
              <input
                autoComplete="email"
                onChange={(event) => setTelegramEmail(event.target.value)}
                placeholder={t('authEmailPlaceholder')}
                required
                type="email"
                value={telegramEmail}
              />
            </span>
            </label>
            {telegramError && <p className="form-error" role="alert">{telegramError}</p>}
            <button
            className="button button-dark account-submit"
            disabled={telegramSubmitting}
            type="submit"
            >
            {t('telegramCompleteRegistration')}
            </button>
          </form>
        ) : (
          <AuthForm
            dialog
            key={mode}
            mode={mode}
            onAuthenticated={onAuthenticated}
            onModeChange={setMode}
            onSuccess={onClose}
          />
        )}
      </section>
    </div>
  )
}
