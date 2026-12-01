export function formatPrice(price: number, options: { currency?: string; showSymbol?: boolean } = {}) {
  const currency = options.currency ?? 'USD'
  const showSymbol = options.showSymbol ?? true
  const formatted = price.toFixed(2)

  // Add thousand separator for larger amounts
  const parts = formatted.split('.')
  const integerPart = Number(parts[0]).toLocaleString('en-US')
  const decimalPart = parts[1]

  let result = ''
  if (showSymbol && currency === 'USD') {
    result += '$'
  }
  result += integerPart
  if (decimalPart) {
    result += `.${decimalPart}`
  }
  if (currency !== 'USD') {
    result += ` ${currency}`
  }

  return result
}
