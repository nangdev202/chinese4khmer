/**
 * Catalog types used by the API. The storefront keeps its own copy in
 * frontend/src/types/store.ts; keep the two in sync when the product shape changes.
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

/** A minimal product summary for list/grid views - excludes detail, sourceUrl, options */
export type ProductSummary = {
  id: string
  name: string
  category: Category
  price: number
  priceLabel?: string
  badge?: string
  art: ProductArtId
  image: string
  symbol: string
}

/** Product with full details, for detail pages and admin panels */
export type ProductDetail = Product & {
  sourceUrl: string
  options?: ProductOption[]
}

/** Filter criteria for product listing endpoints */
export type ProductFilter = {
  category?: Category
  minPrice?: number
  maxPrice?: number
  search?: string
  art?: ProductArtId
  badge?: string
}

/** Response shape for product list API endpoints */
export type ProductListResponse = {
  items: ProductSummary[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}
