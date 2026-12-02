/**
 * Promotion pricing. Every price the customer sees or pays goes through here:
 *
 * - Item sales: automatic promotions WITHOUT a minimum order lower the product price itself
 *   (shown in the store with the old price struck through). The best single sale per item wins.
 * - Cart discounts: automatic promotions WITH a minimum order ("spend $20, get 10% off") and
 *   coupon codes. They apply to the sale-priced cart; only the largest one is used.
 *
 * Percentage values are 1-100. A fixed sale takes that amount off each unit; a fixed cart
 * discount takes it off the eligible items once. Prices never go below zero.
 */
import { HttpError } from '../errors/httpError.js'
import { promotionRepository, type Promotion } from '../repositories/promotionRepository.js'

const CACHE_MS = 15_000
let liveCache: { at: number; promotions: Promise<Promotion[]> } | undefined

/** Call after admin changes so the store picks them up immediately. */
export function invalidatePromotions() {
  liveCache = undefined
}

function livePromotions() {
  if (!liveCache || Date.now() - liveCache.at > CACHE_MS) {
    const promotions = promotionRepository.listLive()
    liveCache = { at: Date.now(), promotions }
    // A failed load must not be cached.
    promotions.catch(() => { liveCache = undefined })
  }
  return liveCache.promotions
}

type Priceable = { id: string; category: string }

const toCents = (amount: number) => Math.round(amount * 100)

function appliesTo(promotion: Promotion, product: Priceable) {
  if (promotion.scope === 'all') return true
  if (promotion.scope === 'category') return promotion.targets.includes(product.category)
  return promotion.targets.includes(product.id)
}

const isItemSale = (promotion: Promotion) => promotion.kind === 'automatic' && !promotion.minOrderAmount

function salePriceCents(listCents: number, promotion: Promotion) {
  if (promotion.type === 'percentage') return Math.max(0, Math.round(listCents * (100 - promotion.value) / 100))
  return Math.max(0, listCents - toCents(promotion.value))
}

/** The item sale that gives this product the lowest price (judged on `referencePrice`). */
function bestSaleFor(promotions: Promotion[], product: Priceable, referencePrice: number) {
  const listCents = toCents(referencePrice)
  if (listCents <= 0) return undefined
  let best: Promotion | undefined
  let bestCents = listCents
  for (const promotion of promotions) {
    if (!isItemSale(promotion) || !appliesTo(promotion, product)) continue
    const cents = salePriceCents(listCents, promotion)
    if (cents < bestCents) {
      best = promotion
      bestCents = cents
    }
  }
  return best
}

/** What the storefront shows about a sale (never internal details such as limits). */
export type SaleBadge = { name: string; type: Promotion['type']; value: number; endsAt?: string }

type ProductWithOptions = Priceable & {
  price: number
  priceLabel?: string
  options?: { id: string; price: number }[]
}

/**
 * Storefront prices: sale price in `price`, the original in `compareAtPrice`, the same for each
 * option, and the "From $x" label recomputed from the sale prices.
 */
export async function withSalePrices<T extends ProductWithOptions>(products: T[]) {
  const sales = (await livePromotions()).filter(isItemSale)
  if (!sales.length) return products
  return products.map((product) => {
    const reference = product.options?.length ? Math.min(...product.options.map((option) => option.price)) : product.price
    const sale = bestSaleFor(sales, product, reference)
    if (!sale) return product
    const discount = (price: number) => salePriceCents(toCents(price), sale) / 100
    const price = discount(product.price)
    const options = product.options?.map((option) => ({ ...option, price: discount(option.price), compareAtPrice: option.price }))
    const lowest = options?.length ? Math.min(...options.map((option) => option.price)) : price
    const priceLabel = product.priceLabel?.startsWith('From $')
      ? `From $${lowest.toFixed(2)}`
      : product.priceLabel?.startsWith('$') ? `$${price.toFixed(2)}` : product.priceLabel
    const badge: SaleBadge = { name: sale.name, type: sale.type, value: sale.value, ...(sale.endsAt ? { endsAt: sale.endsAt } : {}) }
    return {
      ...product,
      price,
      compareAtPrice: product.price,
      ...(priceLabel ? { priceLabel } : {}),
      ...(options ? { options } : {}),
      sale: badge,
    }
  })
}

export type QuoteLine = Priceable & { listPrice: number }

export type CodeStatus =
  | { status: 'applied' }
  | { status: 'not_better'; message: string }
  | { status: 'invalid'; reason: CodeProblem; message: string; minOrderAmount?: number }

export type CodeProblem = 'unknown' | 'expired' | 'not_started' | 'paused' | 'min_order' | 'no_items' | 'used_up' | 'customer_limit'

const PROBLEM_MESSAGES: Record<CodeProblem, string> = {
  unknown: "This code isn't valid",
  expired: 'This code has expired',
  not_started: "This code isn't active yet",
  paused: "This code isn't active right now",
  min_order: 'Your order is below the minimum for this code',
  no_items: "This code doesn't apply to the items in your cart",
  used_up: 'This code has been fully used',
  customer_limit: "You've already used this code",
}

export type Quote = {
  lines: { listPrice: number; unitPrice: number; promotionId?: string }[]
  /** Before any promotion. */
  listSubtotal: number
  /** After item sales, before the cart discount. */
  subtotal: number
  saleSavings: number
  discount?: { promotionId: string; name: string; code?: string; amount: number }
  total: number
  code?: CodeStatus
}

function cartDiscountCents(promotion: Promotion, lines: { product: Priceable; cents: number }[]) {
  const eligible = lines.filter((line) => appliesTo(promotion, line.product)).reduce((sum, line) => sum + line.cents, 0)
  if (eligible <= 0) return 0
  return promotion.type === 'percentage'
    ? Math.min(eligible, Math.round(eligible * promotion.value / 100))
    : Math.min(eligible, toCents(promotion.value))
}

function problem(reason: CodeProblem, minOrderAmount?: number): CodeStatus {
  return { status: 'invalid', reason, message: PROBLEM_MESSAGES[reason], ...(minOrderAmount ? { minOrderAmount } : {}) }
}

/** Prices a cart. `userId` enables the per-customer limit check (orders re-check it under lock). */
export async function quote(items: QuoteLine[], options: { code?: string; userId?: number } = {}): Promise<Quote> {
  const live = await livePromotions()
  const sales = live.filter(isItemSale)
  const priced = items.map((item) => {
    const sale = bestSaleFor(sales, item, item.listPrice)
    const cents = sale ? salePriceCents(toCents(item.listPrice), sale) : toCents(item.listPrice)
    return { product: item, listCents: toCents(item.listPrice), cents, promotionId: sale?.id }
  })
  const listSubtotal = priced.reduce((sum, line) => sum + line.listCents, 0)
  const subtotal = priced.reduce((sum, line) => sum + line.cents, 0)

  // Best automatic cart discount whose minimum is met.
  let best: { promotion: Promotion; cents: number } | undefined
  for (const promotion of live) {
    if (promotion.kind !== 'automatic' || !promotion.minOrderAmount) continue
    if (subtotal < toCents(promotion.minOrderAmount)) continue
    const cents = cartDiscountCents(promotion, priced)
    if (cents > (best?.cents ?? 0)) best = { promotion, cents }
  }

  let code: CodeStatus | undefined
  const entered = options.code?.trim().toUpperCase()
  if (entered) {
    const promotion = await promotionRepository.findByCode(entered)
    const now = Date.now()
    if (!promotion || promotion.kind !== 'code') code = problem('unknown')
    else if (!promotion.isActive) code = problem('paused')
    else if (new Date(promotion.startsAt).getTime() > now) code = problem('not_started')
    else if (promotion.endsAt && new Date(promotion.endsAt).getTime() <= now) code = problem('expired')
    else if (promotion.maxUses != null && promotion.uses >= promotion.maxUses) code = problem('used_up')
    else if (promotion.minOrderAmount && subtotal < toCents(promotion.minOrderAmount)) code = problem('min_order', promotion.minOrderAmount)
    else if (options.userId && promotion.maxUsesPerCustomer != null
      && await promotionRepository.usesBy(promotion.id, options.userId) >= promotion.maxUsesPerCustomer) code = problem('customer_limit')
    else {
      const cents = cartDiscountCents(promotion, priced)
      if (cents <= 0) code = problem('no_items')
      else if (best && best.cents >= cents) code = { status: 'not_better', message: 'A bigger discount is already applied to this order' }
      else {
        best = { promotion, cents }
        code = { status: 'applied' }
      }
    }
  }

  const discountCents = best?.cents ?? 0
  return {
    lines: priced.map((line) => ({
      listPrice: line.listCents / 100,
      unitPrice: line.cents / 100,
      ...(line.promotionId ? { promotionId: line.promotionId } : {}),
    })),
    listSubtotal: listSubtotal / 100,
    subtotal: subtotal / 100,
    saleSavings: (listSubtotal - subtotal) / 100,
    ...(best ? {
      discount: {
        promotionId: best.promotion.id,
        name: best.promotion.name,
        ...(best.promotion.code ? { code: best.promotion.code } : {}),
        amount: discountCents / 100,
      },
    } : {}),
    total: Math.max(0, subtotal - discountCents) / 100,
    ...(code ? { code } : {}),
  }
}

/** For order creation: a code the customer entered must actually apply. */
export function assertCodeUsable(result: Quote) {
  if (result.code?.status === 'invalid') throw new HttpError(400, result.code.message)
}
