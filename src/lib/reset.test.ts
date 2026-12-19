import { describe, expect, it } from 'vitest'
import type { Item } from '../data/types'
import { resetItems } from './reset'

const item = (overrides: Partial<Item>): Item => ({
  id: 'item',
  name: 'Produkt',
  qty: 1,
  unit: 'szt',
  categoryId: 'category',
  checked: true,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  ...overrides,
})

describe('resetItems', () => {
  it('unchecks every active product in mode A', () => {
    const items = [
      item({ id: 'one', recurring: false }),
      item({ id: 'two', recurring: true }),
    ]

    expect(resetItems(items, 'uncheckAll', 100)).toEqual([
      item({ id: 'one', recurring: false, checked: false, updatedAt: 100 }),
      item({ id: 'two', recurring: true, checked: false, updatedAt: 100 }),
    ])
  })

  it('keeps recurring products active and soft-deletes other products in mode B', () => {
    const items = [
      item({ id: 'recurring', recurring: true }),
      item({ id: 'one-off', recurring: false }),
    ]

    expect(resetItems(items, 'keepRecurring', 100)).toEqual([
      item({
        id: 'recurring',
        recurring: true,
        checked: false,
        updatedAt: 100,
      }),
      item({
        id: 'one-off',
        recurring: false,
        checked: true,
        deletedAt: 100,
        updatedAt: 100,
      }),
    ])
  })

  it('does not include already deleted products', () => {
    expect(
      resetItems([item({ id: 'deleted', deletedAt: 50 })], 'uncheckAll', 100),
    ).toEqual([])
  })
})
