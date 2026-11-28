import React, { useEffect, useMemo, useState } from 'react'
import { IDR_PER_USD, KHR_PER_USD, PreferencesContext, translations } from './preferences'
import type { Currency, Language, Preferences } from './preferences'

export const PreferencesProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [language, setLanguage] = useState<Language>('en')
  const [currency, setCurrency] = useState<Currency>('USD')

  useEffect(() => {
    document.documentElement.lang = language === 'kh' ? 'km' : 'en'
  }, [language])

  const value = useMemo<Preferences>(() => {
    const t = (key: keyof typeof translations.en) => translations[language][key]
    const formatCurrency = (amountInThousandsOfIdr: number) => {
      const usdAmount = (amountInThousandsOfIdr * 1000) / IDR_PER_USD
      if (currency === 'USD') {
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(usdAmount)
      }

      const khrAmount = usdAmount * KHR_PER_USD
      return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(khrAmount)} ៛`
    }

    return {
      language,
      currency,
      setLanguage,
      setCurrency,
      t,
      formatPrice: formatCurrency,
      formatTotal: formatCurrency,
    }
  }, [currency, language])

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}
