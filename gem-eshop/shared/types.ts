/**
 * Shared types between server and frontend.
 * Keep this self-contained to avoid circular dependencies.
 */

export type Category = 'Top-up' | 'Software' | 'Games' | 'Gift cards' | 'eBook'

export type ProductArtId =
  | 'art-ml'
  | 'art-fire'
  | 'art-pubg'
  | 'art-telegram'
  | 'art-google'
  | 'art-windows'
  | 'art-office'
  | 'art-canva'
  | 'art-razer'
  | 'art-playstation'
  | 'art-minecraft'
  | 'art-gta'
  | 'art-roblox'
  | 'art-genshin'
  | 'art-valorant'
  | 'art-spotify'
  | 'art-discord'
  | 'art-steam'
  | 'art-google-play'
  | 'art-stardew'
  | 'art-aov'
  | 'art-wildrift'
  | 'art-clash'
  | 'art-apple-music'
  | 'art-creative-cloud'
  | 'art-terraria'
  | 'art-xbox'
  | 'art-nintendo'
  | 'art-ebook'
  | 'art-topup'

export type Product = {
  id: string
  name: string
  category: Category
  price: number
  priceLabel?: string
  badge?: string
  art: ProductArtId
  image: string
  symbol: string
  detail: string
  sourceUrl?: string
  options?: ProductOption[]
}

export type ProductOption = {
  id: string
  name: string
  group: string
  price: number
}

export type CartItem = {
  product: Product
  playerId?: string
  optionId?: string
  optionName?: string
}

export type PublicUser = {
  id: string
  name: string
  email: string
  isAdmin: boolean
}

export type StoreCustomer = {
  id: string
  name: string
  email: string
  isAdmin: boolean
}

export type StoreOrder = {
  id: string
  createdAt: string
  name: string
  email: string
  itemCount: number
  total: number
  status: 'Awaiting payment' | 'Paid' | 'Failed'
  paymentQr?: string
  paymentReference?: string
  paymentError?: string
}