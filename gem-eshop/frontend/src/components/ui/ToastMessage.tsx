import { Check, X } from 'lucide-react'
import { useLanguage } from '../../i18n'

type ToastMessageProps = {
  message: string
  onDismiss: () => void
}

export function ToastMessage({ message, onDismiss }: ToastMessageProps) {
  const { t } = useLanguage()
  return (
    <div className="toast-message" role="status">
      <span><Check size={15} /></span>
      {message}
      <button aria-label={t('dismissMessage')} onClick={onDismiss} type="button">
        <X size={14} />
      </button>
    </div>
  )
}
