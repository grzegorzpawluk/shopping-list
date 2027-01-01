import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ShoppingListDatabase } from '../../data/db'
import { DexieRepository } from '../../data/dexieRepository'
import type { Item } from '../../data/types'
import { strings } from '../../lib/strings'
import { NewMonthDialog } from './NewMonthDialog'

let database: ShoppingListDatabase
let repository: DexieRepository

const item = (overrides: Partial<Item>): Item => ({
  id: 'item',
  name: 'Mleko',
  qty: 1,
  unit: 'l',
  categoryId: 'category',
  checked: true,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  revision: 1,
  ...overrides,
})

beforeEach(async () => {
  database = new ShoppingListDatabase(
    `shopping-list-reset-${Date.now()}-${Math.random()}`,
  )
  repository = new DexieRepository(database)
  await repository.initialize()
})

afterEach(async () => {
  cleanup()
  await database.delete()
})

describe('NewMonthDialog', () => {
  it('confirms mode A and reports the previous state for undo', async () => {
    const user = userEvent.setup()
    const before = item({})
    await repository.upsertItem(before)
    const onApplied = vi.fn()

    render(
      <NewMonthDialog
        open
        items={[before]}
        onApplied={onApplied}
        onClose={() => undefined}
        repository={repository}
      />,
    )

    await user.click(screen.getByRole('button', { name: strings.resetConfirm }))

    await waitFor(async () => {
      expect(await repository.getItems()).toEqual([
        expect.objectContaining({ id: 'item', checked: false }),
      ])
    })
    expect(onApplied).toHaveBeenCalledWith([before], strings.resetCompleted)
  })

  it('uses mode B to soft-delete non-recurring products', async () => {
    const user = userEvent.setup()
    const recurring = item({ id: 'recurring', recurring: true })
    const oneOff = item({ id: 'one-off', recurring: false })
    await repository.bulkApply({ items: [recurring, oneOff] })

    render(
      <NewMonthDialog
        open
        items={[recurring, oneOff]}
        onApplied={() => undefined}
        onClose={() => undefined}
        repository={repository}
      />,
    )

    await user.click(
      screen.getByRole('radio', { name: strings.resetKeepRecurring }),
    )
    await user.click(screen.getByRole('button', { name: strings.resetConfirm }))

    await waitFor(async () => {
      const items = await repository.getItems()
      expect(items.find(({ id }) => id === 'recurring')).toMatchObject({
        checked: false,
        deletedAt: null,
      })
      expect(items.find(({ id }) => id === 'one-off')?.deletedAt).toEqual(
        expect.any(Number),
      )
    })
  })
})
