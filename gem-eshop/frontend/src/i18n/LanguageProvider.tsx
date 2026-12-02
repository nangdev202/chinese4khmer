import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { LanguageContext, type LanguageContextValue } from './context'
import { categoryKeys, productDetails, translations, type Language } from './translations'

/** Stores the chosen language, keeps <html lang> and the page title in sync, and provides t(). */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const savedLanguage = window.localStorage.getItem('gemcambo-language')
    return savedLanguage === 'km' ? 'km' : 'en'
  })

  useEffect(() => {
    window.localStorage.setItem('gemcambo-language', language)
    document.documentElement.lang = language
    document.title = translations[language].pageTitle
    document.querySelector('meta[name="description"]')?.setAttribute('content', translations[language].pageDescription)
  }, [language])

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (key, replacements = {}) => {
      let text: string = translations[language][key]
      for (const [name, replacement] of Object.entries(replacements)) {
        text = text.replaceAll(`{${name}}`, String(replacement))
      }
      return text
    },
    categoryLabel: (category) => translations[language][categoryKeys[category]],
    productName: (product) => product.id === 'mlbb-ph' && language === 'km'
      ? 'Mobile Legends (ហ្វីលីពីន)'
      : product.name,
    productDetail: (product) => language === 'km'
      ? productDetails[product.id] ?? product.detail
      : product.detail,
    productBadge: (badge) => {
      if (language === 'en') return badge
      if (badge === 'Popular') return translations.km.badgePopular
      if (badge === 'AI pick') return translations.km.badgeAiPick
      const options = badge.match(/^(\d+) options$/)
      return options
        ? translations.km.badgeOptions.replace('{count}', options[1])
        : badge
    },
  }), [language, setLanguage])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
