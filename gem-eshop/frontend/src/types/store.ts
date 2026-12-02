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
  /** Set by the API for every active product; missing = in stock. */
  availability?: 'in_stock' | 'low_stock' | 'out_of_stock'
  /** Only sent when stock is low. */
  stockLeft?: number
  /** 1 = best seller over the last 60 days; unset when the product has no recent sales. */
  salesRank?: number
  /** Set while an automatic sale runs: `price` is the sale price, this is the original. */
  compareAtPrice?: number
  sale?: ProductSale
  /** Indicates if product is in user's favorites. */
  isFavorite?: boolean
}

export type ProductOption = {
  id: string
  name: string
  group: string
  /** Sale price while a sale runs. */
  price: number
  /** Price before the sale. */
  compareAtPrice?: number
}

/** Automatic sale shown on a product (from the API). */
export type ProductSale = { name: string; type: 'percentage' | 'fixed'; value: number; endsAt?: string }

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
  phone?: string
  street?: string
  city?: string
  postalCode?: string
  country?: string
  isAdmin: boolean
}

/** Currency a KHQR is issued in. Order totals are always USD. */
export type PaymentCurrency = 'USD' | 'KHR'

/** khqr = Bakong KHQR, card = Stripe, telegram = Telegram Bot payments. */
export type PaymentMethod = 'khqr' | 'card' | 'telegram'
/** `cash` only comes from in-store POS sales. */
export type OrderPaymentMethod = PaymentMethod | 'wallet' | 'cash'

export type WalletEntry = {
  id: string
  amount: number
  entryType: string
  description: string
  orderId?: string
  actorUserId?: string
  createdAt: string
}

export type WalletAccount = {
  balance: number
  currency: 'USD'
  entries: WalletEntry[]
}

export type StoreOrder = {
  id: string
  createdAt: string
  orderType?: 'purchase' | 'wallet_topup'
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
  paymentMethod?: OrderPaymentMethod
  /** Client-only: Telegram invoice link created at checkout. */
  paymentUrl?: string
  paidAt?: string
  paymentError?: string
  /** Set when a cart discount applied: total = subtotal - discount. */
  subtotal?: number
  discount?: number
  promotionCode?: string
}

/** Server-side cart pricing (sales and coupon code). */
export type CartQuote = {
  lines: { listPrice: number; unitPrice: number; promotionId?: string }[]
  listSubtotal: number
  subtotal: number
  saleSavings: number
  discount?: { promotionId: string; name: string; code?: string; amount: number }
  total: number
  code?:
    | { status: 'applied' }
    | { status: 'not_better'; message: string }
    | { status: 'invalid'; reason: string; message: string; minOrderAmount?: number }
}
