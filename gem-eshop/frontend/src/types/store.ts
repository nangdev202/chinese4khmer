/**
 * Domain types for the storefront. They mirror the API's JSON responses
 * (backend/types/catalog.ts and the order/auth controllers); keep them in sync.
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
  | 'art-youtube'
  | 'art-game-key'
  | 'art-netflix'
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

export type StoreCustomer = {
  id: string
  name: string
  email: string
  isAdmin: boolean
}

/** Currency a KHQR is issued in. Order totals are always USD. */
export type PaymentCurrency = 'USD' | 'KHR'

/** khqr = Bakong KHQR, card = Stripe, telegram = Telegram Bot payments. */
export type PaymentMethod = 'khqr' | 'card' | 'telegram'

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
  paymentExpiresAt?: string
  paymentDeeplink?: string
  /** Currency and amount of the current QR. */
  paymentCurrency?: PaymentCurrency
  paymentAmount?: number
  paymentMethod?: PaymentMethod
  /** Client-only: Telegram invoice link created at checkout. */
  paymentUrl?: string
  paidAt?: string
  paymentError?: string
}
