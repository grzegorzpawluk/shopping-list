import { describe, expect, it } from 'vitest'
import type { Category, ExportFile, Item } from '../data/types'
import { buildImportChanges, createExportFile, parseExportFile } from './schema'

const category: Category = {
  id: 'category',
  name: 'Inne',
  order: 0,
  updatedAt: 1,
  deletedAt: null,
}

const item: Item = {
  id: 'item',
  name: 'Mleko',
  qty: 1,
  unit: 'l',
  categoryId: 'category',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
}

const exported: ExportFile = {
  version: 1,
  exportedAt: 10,
  categories: [category],
  items: [item],
}

describe('export/import schema', () => {
  it('creates and parses a valid export', () => {
    expect(parseExportFile(createExportFile([category], [item]))).toMatchObject(
      {
        version: 1,
        categories: [category],
        items: [item],
      },
    )
  })

  it('rejects invalid JSON structure', () => {
    expect(() => parseExportFile({ version: 2 })).toThrow()
    expect(() =>
      parseExportFile({ ...exported, items: [{ ...item, qty: 0 }] }),
    ).toThrow()
  })

  it('rejects unknown units and category references', () => {
    expect(() =>
      parseExportFile({ ...exported, items: [{ ...item, unit: 'bad' }] }),
    ).toThrow()
    expect(() =>
      parseExportFile({
        ...exported,
        items: [{ ...item, categoryId: 'missing' }],
      }),
    ).toThrow()
  })

  it('soft-deletes current data in replace mode and adds imported data', () => {
    const oldItem = { ...item, id: 'old', name: 'Stary' }
    const changes = buildImportChanges(
      [category],
      [oldItem],
      exported,
      'replace',
      100,
    )

    expect(changes.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'old', deletedAt: 100 }),
        expect.objectContaining({ id: 'item', deletedAt: null }),
      ]),
    )
  })

  it('merges normalized duplicate names and quantities without a dialog', () => {
    const changes = buildImportChanges(
      [category],
      [{ ...item, qty: 1, unit: 'l' }],
      {
        ...exported,
        items: [
          { ...item, id: 'imported', name: '  MLEKO  ', qty: 2, unit: 'l' },
        ],
      },
      'merge',
      100,
    )

    expect(changes.items).toEqual([
      expect.objectContaining({
        id: 'item',
        qty: 3,
        unit: 'l',
        checked: false,
      }),
    ])
  })

  it('keeps incomparable imported products separate', () => {
    const changes = buildImportChanges(
      [category],
      [item],
      {
        ...exported,
        items: [
          {
            ...item,
            id: 'imported',
            name: 'mleko',
            qty: 1,
            unit: 'kg',
          },
        ],
      },
      'merge',
      100,
    )

    expect(changes.items).toHaveLength(2)
  })
})
