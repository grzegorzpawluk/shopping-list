import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShoppingListDatabase } from '../../data/db'
import { DexieRepository } from '../../data/dexieRepository'
import type { ExportFile } from '../../data/types'
import { strings } from '../../lib/strings'
import { ImportExportDialog } from './ImportExportDialog'

let database: ShoppingListDatabase
let repository: DexieRepository

beforeEach(async () => {
  database = new ShoppingListDatabase(
    `shopping-list-transfer-${Date.now()}-${Math.random()}`,
  )
  repository = new DexieRepository(database)
  await repository.initialize()
})

afterEach(async () => {
  cleanup()
  await database.delete()
})

describe('ImportExportDialog', () => {
  it('shows an error and does not modify data for invalid JSON', async () => {
    const user = userEvent.setup()
    render(
      <ImportExportDialog
        open
        onClose={() => undefined}
        repository={repository}
      />,
    )

    const file = new File(['{}'], 'invalid.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText(strings.importList), file)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await expect(repository.getItems()).resolves.toEqual([])
  })

  it('offers replace and merge after a valid import', async () => {
    const user = userEvent.setup()
    const categories = await repository.getCategories()
    const other = categories.find(({ name }) => name === 'Inne')
    if (!other) throw new Error('Missing Inne category')

    const exported: ExportFile = {
      version: 1,
      exportedAt: 100,
      categories: [other],
      items: [
        {
          id: 'imported',
          name: 'Chleb',
          qty: 1,
          unit: 'szt',
          categoryId: other.id,
          checked: false,
          recurring: false,
          createdAt: 100,
          updatedAt: 100,
          deletedAt: null,
        },
      ],
    }

    render(
      <ImportExportDialog
        open
        onClose={() => undefined}
        repository={repository}
      />,
    )

    const file = new File([JSON.stringify(exported)], 'valid.json', {
      type: 'application/json',
    })
    await user.upload(screen.getByLabelText(strings.importList), file)

    await user.click(
      await screen.findByRole('button', { name: strings.importMerge }),
    )

    await waitFor(async () => {
      expect(await repository.getItems()).toEqual([
        expect.objectContaining({ id: 'imported', name: 'Chleb' }),
      ])
    })
  })
})
