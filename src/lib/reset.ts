import type { Item } from '../data/types'

export type ResetMode = 'uncheckAll' | 'keepRecurring'

export function resetItems(
  items: readonly Item[],
  mode: ResetMode,
  timestamp = Date.now(),
): Item[] {
  return items
    .filter((item) => item.deletedAt === null)
    .map((item) => {
      if (mode === 'uncheckAll') {
        return {
          ...item,
          checked: false,
          updatedAt: timestamp,
        }
      }

      if (item.recurring) {
        return {
          ...item,
          checked: false,
          updatedAt: timestamp,
        }
      }

      return {
        ...item,
        deletedAt: timestamp,
        updatedAt: timestamp,
      }
    })
}
