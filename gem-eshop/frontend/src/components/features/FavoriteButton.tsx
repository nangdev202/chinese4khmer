import { useState } from 'react'
import { Heart } from 'lucide-react'
import { useFavorites } from '../../app/favoritesContext'
import { useLanguage } from '../../i18n'
import type { Product } from '../../types/store'

type FavoriteButtonProps = {
  product: Pick<Product, 'id' | 'name'>
  /** `icon`: round heart over a product image. `button`: full button with a label. */
  variant?: 'icon' | 'button'
  className?: string
  onChange?: (saved: boolean) => void
  onError?: (message: string) => void
}

/** Heart that saves a product to the customer's favorites (visitors are asked to sign in). */
export function FavoriteButton({ product, variant = 'icon', className = '', onChange, onError }: FavoriteButtonProps) {
  const { t } = useLanguage()
  const { isFavorite, toggle } = useFavorites()
  const [pop, setPop] = useState(false)
  const saved = isFavorite(product.id)
  const label = saved ? t('removeFromFavorites') : t('addToFavorites')

  async function onClick(event: React.MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    try {
      const next = await toggle(product)
      if (next) {
        setPop(true)
        window.setTimeout(() => setPop(false), 400)
      }
      onChange?.(next)
    } catch (error) {
      onError?.(error instanceof Error ? error.message : t('favoritesError'))
    }
  }

  if (variant === 'button') {
    return (
      <button
        aria-pressed={saved}
        className={`button button-light favorite-button${saved ? ' is-saved' : ''}${pop ? ' is-popping' : ''} ${className}`}
        onClick={(event) => void onClick(event)}
        type="button"
      >
        <Heart size={16} fill={saved ? 'currentColor' : 'none'} /> {saved ? t('savedToFavorites') : t('addToFavorites')}
      </button>
    )
  }
  return (
    <button
      aria-label={`${label}: ${product.name}`}
      aria-pressed={saved}
      className={`favorite-icon${saved ? ' is-saved' : ''}${pop ? ' is-popping' : ''} ${className}`}
      onClick={(event) => void onClick(event)}
      title={label}
      type="button"
    >
      <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}
