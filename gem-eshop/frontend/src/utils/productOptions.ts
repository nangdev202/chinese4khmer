import type { CartItem, ProductOption } from '../types/store'

export const optionGroupTranslationKeys = {
  Popular: 'optionGroupPopular',
  'First top-up bonus': 'optionGroupFirstTopup',
  'Diamond packs': 'optionGroupDiamondPacks',
  'Passes & bundles': 'optionGroupPasses',
} as const

export function groupProductOptions(options: ProductOption[] = []) {
  const groups: Array<{ group: string; options: ProductOption[] }> = []
  for (const option of options) {
    const currentGroup = groups.find(({ group }) => group === option.group)
    if (currentGroup) currentGroup.options.push(option)
    else groups.push({ group: option.group, options: [option] })
  }
  return groups
}

/** Price actually charged for a cart line: the selected option's price, else the product's. */
export function cartItemPrice(item: CartItem) {
  return item.product.options?.find((option) => option.id === item.optionId)?.price ?? item.product.price
}
