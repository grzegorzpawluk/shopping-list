import { describe, expect, it } from 'vitest'
import type { Item } from '../data/types'
import {
  findDuplicate,
  findDuplicateGroups,
  findDuplicateMatch,
  mergeQty,
} from './duplicates'

const existingItem: Item = {
  id: 'existing',
  name: 'Mleko',
  qty: 1,
  unit: 'l',
  categoryId: 'other',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
}

describe('findDuplicate', () => {
  it('matches names regardless of case, whitespace, and diacritics', () => {
    expect(findDuplicate([existingItem], '  mLEkO  ')).toBe(existingItem)
  })

  it('includes checked products but ignores soft-deleted products', () => {
    const checkedItem = { ...existingItem, checked: true }
    const deletedItem = { ...existingItem, deletedAt: 2 }

    expect(findDuplicate([checkedItem], 'mleko')).toBe(checkedItem)
    expect(findDuplicate([deletedItem], 'mleko')).toBeUndefined()
  })

  it('can exclude the item being edited', () => {
    expect(
      findDuplicate([existingItem], 'mleko', existingItem.id),
    ).toBeUndefined()
  })

  it('does not match an empty normalized name', () => {
    expect(findDuplicate([existingItem], '   ')).toBeUndefined()
  })

  it('matches emoji and punctuation as deterministic normalized equivalents', () => {
    expect(findDuplicate([existingItem], '  🥛 mLEkO!  ')).toBe(
      existingItem,
    )
  })

  it('distinguishes exact and similar duplicate matches', () => {
    expect(findDuplicateMatch([existingItem], ' mleko ')).toEqual({
      kind: 'exact',
      item: existingItem,
    })
    expect(
      findDuplicateMatch(
        [{ ...existingItem, name: 'Masło' }],
        'Masło jeśli na promocji',
      )?.kind,
    ).toBe('similar')
  })

  it('proposes an existing product for additional product information', () => {
    expect(
      findDuplicate(
        [{ ...existingItem, name: 'Masło' }],
        'Masło jeśli na promocji',
      )?.name,
    ).toBe('Masło')
  })

  it('does not propose unrelated products', () => {
    expect(
      findDuplicate(
        [{ ...existingItem, name: 'Chleb' }],
        'Herbata zielona',
      ),
    ).toBeUndefined()
  })
})

describe('findDuplicateGroups', () => {
  it('groups only active products by normalized name and keeps a stable order', () => {
    const later = { ...existingItem, id: 'later', createdAt: 3 }
    const earlier = {
      ...existingItem,
      id: 'earlier',
      name: ' mleko ',
      createdAt: 2,
    }
    const deleted = { ...existingItem, id: 'deleted', deletedAt: 4 }
    const other = { ...existingItem, id: 'other', name: 'Chleb' }

    expect(findDuplicateGroups([later, deleted, other, earlier])).toEqual([
      [earlier, later],
    ])
  })
})

describe('mergeQty', () => {
  it('adds compatible quantities using the existing product unit', () => {
    expect(mergeQty({ qty: 1, unit: 'kg' }, { qty: 500, unit: 'g' })).toEqual({
      kind: 'merged',
      qty: 1.5,
      unit: 'kg',
    })
  })

  it('adds quantities with matching units', () => {
    expect(mergeQty({ qty: 1, unit: 'l' }, { qty: 2, unit: 'l' })).toEqual({
      kind: 'merged',
      qty: 3,
      unit: 'l',
    })
  })

  it('marks quantities with incomparable units as incompatible', () => {
    expect(mergeQty({ qty: 1, unit: 'szt' }, { qty: 1, unit: 'kg' })).toEqual({
      kind: 'incompatible',
    })
  })
})
