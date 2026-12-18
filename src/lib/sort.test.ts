import { describe, expect, it } from 'vitest'
import type { Category, Item } from '../data/types'
import { sortItems, type ItemSortMode } from './sort'

const categories: Category[] = [
  {
    id: 'produce',
    name: 'Warzywa',
    order: 0,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'dairy',
    name: 'Nabiał',
    order: 1,
    updatedAt: 1,
    deletedAt: null,
  },
]

const items: Item[] = [
  {
    id: 'milk-bought',
    name: 'A Mleko',
    qty: 1,
    unit: 'l',
    categoryId: 'dairy',
    checked: true,
    recurring: false,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'carrot',
    name: 'Marchew',
    qty: 1,
    unit: 'szt',
    categoryId: 'produce',
    checked: true,
    recurring: false,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'yogurt',
    name: 'Jogurt',
    qty: 1,
    unit: 'szt',
    categoryId: 'dairy',
    checked: false,
    recurring: false,
    createdAt: 30,
    updatedAt: 30,
    deletedAt: null,
  },
  {
    id: 'milk',
    name: 'Mleko',
    qty: 1,
    unit: 'l',
    categoryId: 'dairy',
    checked: false,
    recurring: false,
    createdAt: 10,
    updatedAt: 10,
    deletedAt: null,
  },
  {
    id: 'apple',
    name: 'Jabłko',
    qty: 1,
    unit: 'szt',
    categoryId: 'produce',
    checked: false,
    recurring: false,
    createdAt: 20,
    updatedAt: 20,
    deletedAt: null,
  },
]

describe('sortItems', () => {
  it.each([
    ['category', ['apple', 'carrot', 'yogurt', 'milk', 'milk-bought']],
    ['name', ['apple', 'carrot', 'yogurt', 'milk', 'milk-bought']],
    ['createdAt', ['apple', 'carrot', 'milk', 'yogurt', 'milk-bought']],
  ] as const)(
    'sorts by %s with checked items last within each category',
    (mode: ItemSortMode, expectedIds: readonly string[]) => {
      expect(sortItems(items, categories, mode).map((item) => item.id)).toEqual(
        expectedIds,
      )
    },
  )

  it('does not mutate the input array', () => {
    const input = [...items]

    sortItems(input, categories, 'name')

    expect(input).toEqual(items)
  })
})
