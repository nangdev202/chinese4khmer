import {
  Blocks,
  Files,
  Flame,
  Palette,
  PanelsTopLeft,
  Swords,
  type LucideIcon,
} from 'lucide-react'
import {
  siGooglegemini,
  siPlaystation,
  siPubg,
  siRazer,
  siRockstargames,
  siTelegram,
  type SimpleIcon,
} from 'simple-icons'
import type { Product, ProductArtId } from '../types/store'

type ProductIconProps = {
  product: Product
  compact?: boolean
}

type ProductIconDefinition =
  | { brand: SimpleIcon; icon?: never; color: string }
  | { brand?: never; icon: LucideIcon; color: string }

const productIcons: Record<ProductArtId, ProductIconDefinition> = {
  'art-ml': { icon: Swords, color: '#6b5cb5' },
  'art-fire': { icon: Flame, color: '#e76d2f' },
  'art-pubg': { brand: siPubg, color: '#f2aa00' },
  'art-telegram': { brand: siTelegram, color: '#26a5e4' },
  'art-google': { brand: siGooglegemini, color: '#8e75b2' },
  'art-windows': { icon: PanelsTopLeft, color: '#1672c4' },
  'art-office': { icon: Files, color: '#d83b36' },
  'art-canva': { icon: Palette, color: '#168f98' },
  'art-razer': { brand: siRazer, color: '#44d62c' },
  'art-playstation': { brand: siPlaystation, color: '#003791' },
  'art-minecraft': { icon: Blocks, color: '#527b3d' },
  'art-gta': { brand: siRockstargames, color: '#111111' },
}

export function ProductIcon({ product, compact = false }: ProductIconProps) {
  const definition = productIcons[product.art]
  const brand = 'brand' in definition ? definition.brand : undefined
  const Icon = 'icon' in definition ? definition.icon : undefined
  const { color } = definition
  const brandColor = brand ? `#${brand.hex}` : color

  return (
    <span
      aria-hidden="true"
      className={`product-icon-tile ${compact ? 'product-icon-compact' : ''}`}
      style={{ color: brandColor }}
    >
      {brand ? (
        <svg focusable="false" viewBox="0 0 24 24">
          <path d={brand.path} fill="currentColor" />
        </svg>
      ) : Icon ? (
        <Icon aria-hidden="true" focusable="false" strokeWidth={1.8} />
      ) : null}
    </span>
  )
}
