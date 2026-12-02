import { createContext } from 'react'
import type { Category, Product } from '../types/store'
import type { Language, TranslationKey } from './translations'

export type LanguageContextValue = {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: TranslationKey, replacements?: Record<string, string | number>) => string
  categoryLabel: (category: Category) => string
  productName: (product: Product) => string
  productDetail: (product: Product) => string
  productBadge: (badge: string) => string
}

export const LanguageContext = createContext<LanguageContextValue | null>(null)
