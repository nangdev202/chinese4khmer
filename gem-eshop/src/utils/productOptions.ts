import type { ProductOption } from '../types/store'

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
