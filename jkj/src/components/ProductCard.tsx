import React from 'react'
import { translateProductText, usePreferences } from '../context/preferences'

interface ProductCardProps {
  product: {
    id: number
    name: string
    tagline: string
    tagline_color: string
    tag: string
    badge?: string
    badge_color?: string
    discount?: number
    old_price?: number
    price: number
    sold_count: number
  }
}

const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { name, tagline, tag, badge, discount, old_price, price, sold_count } = product
  const { language, t, formatPrice } = usePreferences()
  const displayName = translateProductText(name, language)
  const productName = name.toLowerCase()
  const displayTagline = productName.includes('chatgpt')
    ? t('product.chatgpt.desc')
    : productName.includes('claude')
      ? t('product.claude.desc')
      : productName.includes('midjourney')
        ? t('product.midjourney.desc')
        : productName.includes('capcut')
          ? t('product.capcut.desc')
          : translateProductText(tagline, language)
  const displayTag = translateProductText(tag, language)
  const displayBadge = badge ? translateProductText(badge, language) : undefined
  const formattedOldPrice = old_price ? formatPrice(old_price) : undefined
  const formattedDiscount = discount ? `${discount.toFixed(0)}%` : undefined
  const formattedSold = `${sold_count >= 1000 ? `${(sold_count / 1000).toFixed(1)}k` : sold_count} ${t('card.sold')}`
  const visual = name.toLowerCase().includes('chatgpt')
    ? { symbol: '✳', style: 'from-emerald-100 via-teal-50 to-white', mark: 'bg-emerald-950 text-white' }
    : name.toLowerCase().includes('claude')
      ? { symbol: '✦', style: 'from-orange-100 via-amber-50 to-white', mark: 'bg-[#9a4f2c] text-white' }
      : name.toLowerCase().includes('midjourney')
        ? { symbol: '◉', style: 'from-violet-100 via-fuchsia-50 to-white', mark: 'bg-violet-950 text-white' }
        : name.toLowerCase().includes('capcut')
          ? { symbol: '▶', style: 'from-slate-200 via-slate-50 to-white', mark: 'bg-slate-950 text-white' }
          : { symbol: '✦', style: 'from-sky-100 via-cyan-50 to-white', mark: 'bg-sky-950 text-white' }

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.6rem] border border-slate-200/80 bg-white shadow-[0_8px_28px_rgba(15,35,55,.055)] transition-all duration-300 before:absolute before:inset-x-6 before:top-0 before:z-10 before:h-1 before:rounded-b-full before:bg-gradient-to-r before:from-cyan-500 before:via-emerald-400 before:to-amber-300 before:opacity-0 before:transition-opacity hover:-translate-y-1.5 hover:border-slate-300 hover:shadow-[0_22px_48px_rgba(15,35,55,.12)] hover:before:opacity-100 focus-within:ring-2 focus-within:ring-cyan-600 focus-within:ring-offset-2">
      <div className={`relative isolate flex h-48 items-center justify-center overflow-hidden bg-gradient-to-br ${visual.style}`}>
        <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full border border-white/80 transition-transform duration-700 group-hover:scale-110" />
        <div className="absolute -left-12 -bottom-20 h-48 w-48 rounded-full border border-slate-900/5" />
        {displayBadge && (
          <span className="absolute left-4 top-4 rounded-full border border-white/80 bg-white/85 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.12em] text-slate-700 shadow-sm backdrop-blur">
            {displayBadge}
          </span>
        )}
        {discount && (
          <span className="absolute right-4 top-4 rounded-full bg-rose-600 px-3 py-1.5 text-[10px] font-extrabold tracking-wide text-white shadow-sm">
            {t('card.save')} {formattedDiscount}
          </span>
        )}
        <div className={`relative flex h-[82px] w-[82px] items-center justify-center rounded-[26px] text-4xl shadow-[0_18px_34px_rgba(15,23,42,.16)] transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-105 ${visual.mark}`}>
          {visual.symbol}
        </div>
        <span className="absolute bottom-4 left-4 rounded-full bg-white/75 px-3 py-1 text-[10px] font-bold uppercase tracking-[.13em] text-slate-600 backdrop-blur">
          {displayTag}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-1 flex items-start justify-between gap-3">
          <h3 className="min-h-12 text-[17px] font-extrabold leading-snug tracking-tight text-slate-900">
            {displayName}
          </h3>
        </div>
        <p className="mb-5 text-sm text-slate-500">{displayTagline}</p>

        <div className="mt-auto border-t border-slate-100 pt-4">
          <div className="mb-1 flex items-baseline gap-2">
            <span className="text-xl font-black tracking-tight text-[#08283e]">
              {formatPrice(price)}
            </span>
            {formattedOldPrice && (
              <span className="text-xs font-medium text-slate-400 line-through">
                {formattedOldPrice}
              </span>
            )}
          </div>
          <div className="mb-4 flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="text-amber-400">★</span>
              {formattedSold}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {t('card.available')}
            </span>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            className="flex-1 rounded-xl bg-[#08283e] py-3 text-sm font-bold text-white shadow-[0_8px_18px_rgba(8,40,62,.14)] transition-all hover:bg-[#10425e] active:scale-[.98]"
            onClick={() => alert('Purchase started')}
          >
            {t('card.buy')}
          </button>
          <button
            aria-label={`${t('card.add')}: ${displayName}`}
            className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-lg font-medium text-slate-700 transition-all hover:border-slate-300 hover:bg-slate-50 hover:text-[#08283e] active:scale-[.98]"
            onClick={() => alert('Added to cart')}
          >
            <span aria-hidden="true">+</span>
          </button>
        </div>
      </div>
    </article>
  )
}

export default ProductCard