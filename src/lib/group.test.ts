import { describe, expect, it } from 'vitest'
import type { Item } from '../data/types'
import { groupItemsByCategory } from './group'

const items: Item[] = [
  {
    id: 'item-1',
    name: 'Chleb',
    qty: 1,
    unit: 'szt',
    categoryId: 'bread',
    checked: false,
    recurring: false,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'item-2',
    name: 'Mleko',
    qty: 1,
    unit: 'l',
    categoryId: 'dairy',
    checked: false,
    recurring: false,
    createdAt: 2,
    updatedAt: 2,
    deletedAt: null,
  },
  {
    id: 'item-3',
    name: 'Masło',
    qty: 1,
    unit: 'szt',
    categoryId: 'bread',
    checked: true,
    recurring: false,
    createdAt: 3,
    updatedAt: 3,
    deletedAt: null,
  },
]

describe('groupItemsByCategory', () => {
  it('groups all items by category in first-seen order', () => {
    const groups = groupItemsByCategory(items)

    expect(groups).toEqual([
      { categoryId: 'bread', items: [items[0], items[2]] },
      { categoryId: 'dairy', items: [items[1]] },
    ])
    expect(groups.flatMap((group) => group.items)).toHaveLength(items.length)
  })

  it('does not mutate the input array', () => {
    const input = [...items]

    groupItemsByCategory(input)

    expect(input).toEqual(items)
  })
})
