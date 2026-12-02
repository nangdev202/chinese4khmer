import AdobeCreativeCloud from '@thesvg/react/adobe-creative-cloud'
import AppleMusic from '@thesvg/react/apple-music'
import Canva from '@thesvg/react/canva'
import Discord from '@thesvg/react/discord'
import GeminiGoogle from '@thesvg/react/gemini-google'
import GooglePlay from '@thesvg/react/google-play'
import LeagueOfLegends from '@thesvg/react/league-of-legends'
import MicrosoftOffice from '@thesvg/react/microsoft-office'
import MicrosoftWindows from '@thesvg/react/microsoft-windows'
import Mihoyo from '@thesvg/react/mihoyo'
import Nintendo from '@thesvg/react/nintendo'
import Playstation from '@thesvg/react/playstation'
import Pubg from '@thesvg/react/pubg'
import Razer from '@thesvg/react/razer'
import Roblox from '@thesvg/react/roblox'
import RockstarGames from '@thesvg/react/rockstar-games'
import Spotify from '@thesvg/react/spotify'
import Steam from '@thesvg/react/steam'
import Supercell from '@thesvg/react/supercell'
import Telegram from '@thesvg/react/telegram'
import Valorant from '@thesvg/react/valorant'
import Xbox from '@thesvg/react/xbox'
import Netflix from '@thesvg/react/netflix'
import Youtube from '@thesvg/react/youtube'
import type { SvgIconProps } from '@thesvg/react'
import type { ComponentType } from 'react'
import {
  BookOpen as LucideBookOpen,
  Blocks as LucideBlocks,
  Flame as LucideFlame,
  Gamepad2 as LucideGamepad2,
  Pickaxe as LucidePickaxe,
  Sprout as LucideSprout,
  type LucideIcon,
} from 'lucide-react'
import type { Product, ProductArtId } from '../../types/store'

type ProductIconProps = {
  product: Product
  compact?: boolean
}

type ProductIconDefinition =
  | { brand: ComponentType<SvgIconProps>; icon?: never; monogram?: never; color: string }
  | { brand?: never; icon: LucideIcon; monogram?: never; color: string }
  | { brand?: never; icon?: never; monogram: true; color: string }

const productIcons: Record<ProductArtId, ProductIconDefinition> = {
  'art-ml': { monogram: true, color: '#6b5cb5' },
  'art-fire': { icon: LucideFlame, color: '#e76d2f' },
  'art-pubg': { brand: Pubg, color: '#f2aa00' },
  'art-telegram': { brand: Telegram, color: '#26a5e4' },
  'art-google': { brand: GeminiGoogle, color: '#8e75b2' },
  'art-windows': { brand: MicrosoftWindows, color: '#1672c4' },
  'art-office': { brand: MicrosoftOffice, color: '#d83b36' },
  'art-canva': { brand: Canva, color: '#168f98' },
  'art-razer': { brand: Razer, color: '#44d62c' },
  'art-playstation': { brand: Playstation, color: '#003791' },
  'art-minecraft': { icon: LucideBlocks, color: '#527b3d' },
  'art-gta': { brand: RockstarGames, color: '#111111' },
  'art-roblox': { brand: Roblox, color: '#e2231a' },
  'art-genshin': { brand: Mihoyo, color: '#d6bc8e' },
  'art-valorant': { brand: Valorant, color: '#ff4655' },
  'art-spotify': { brand: Spotify, color: '#1ed760' },
  'art-discord': { brand: Discord, color: '#5865f2' },
  'art-steam': { brand: Steam, color: '#171a21' },
  'art-google-play': { brand: GooglePlay, color: '#34a853' },
  'art-stardew': { icon: LucideSprout, color: '#72a64a' },
  'art-aov': { monogram: true, color: '#d9ac5c' },
  'art-wildrift': { brand: LeagueOfLegends, color: '#c89b3c' },
  'art-clash': { brand: Supercell, color: '#de9a4f' },
  'art-apple-music': { brand: AppleMusic, color: '#fa243c' },
  'art-creative-cloud': { brand: AdobeCreativeCloud, color: '#ed4d3d' },
  'art-terraria': { icon: LucidePickaxe, color: '#70a95b' },
  'art-xbox': { brand: Xbox, color: '#107c10' },
  'art-nintendo': { brand: Nintendo, color: '#e60012' },
  'art-youtube': { brand: Youtube, color: '#ff0033' },
  'art-game-key': { icon: LucideGamepad2, color: '#d9ac5c' },
  'art-netflix': { brand: Netflix, color: '#e50914' },
  'art-ebook': { icon: LucideBookOpen, color: '#72553b' },
  'art-topup': { monogram: true, color: '#647a38' },
}

export function ProductIcon({ product, compact = false }: ProductIconProps) {
  const definition = productIcons[product.art]
  const Brand = 'brand' in definition ? definition.brand : undefined
  const Icon = 'icon' in definition ? definition.icon : undefined
  const { color } = definition

  return (
    <span
      aria-hidden="true"
      className={`product-icon-tile ${compact ? 'product-icon-compact' : ''}`}
      style={{ color }}
    >
      {Brand ? (
        <Brand aria-hidden="true" focusable="false" />
      ) : Icon ? (
        <Icon aria-hidden="true" focusable="false" strokeWidth={1.8} />
      ) : definition.monogram ? (
        <span className="product-icon-monogram">{product.symbol}</span>
      ) : null}
    </span>
  )
}
