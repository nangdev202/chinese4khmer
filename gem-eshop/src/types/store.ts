export type Category = 'Top-up' | 'Software' | 'Games' | 'Gift cards'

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
}

export type CartItem = {
  product: Product
  playerId?: string
}

export type StoreCustomer = {
  name: string
  email: string
}

export type StoreOrder = {
  id: string
  createdAt: string
  name: string
  email: string
  itemCount: number
  total: number
  status: 'Awaiting payment'
}
