import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShoppingListDatabase } from '../../data/db'
import { DexieRepository } from '../../data/dexieRepository'
import type { Item } from '../../data/types'
import { strings } from '../../lib/strings'
import { CategoryManager } from './CategoryManager'

let database: ShoppingListDatabase
let repository: DexieRepository

const baseItem: Item = {
  id: 'item-1',
  name: 'Chleb',
  qty: 1,
  unit: 'szt',
  categoryId: 'category-1',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
}

beforeEach(async () => {
  database = new ShoppingListDatabase(
    `shopping-list-categories-${Date.now()}-${Math.random()}`,
  )
  repository = new DexieRepository(database)
  await repository.initialize()
})

afterEach(async () => {
  cleanup()
  await database.delete()
})

describe('CategoryManager', () => {
  it('adds and renames categories, rejects duplicate names, and protects Inne', async () => {
    const user = userEvent.setup()
    render(
      <CategoryManager
        open
        onClose={() => undefined}
        repository={repository}
      />,
    )

    const newCategoryInput = await screen.findByRole('textbox', {
      name: strings.categoryName,
    })
    await user.type(newCategoryInput, 'Mrożonki')
    await user.click(screen.getByRole('button', { name: strings.addItem }))
    await waitFor(async () =>
      expect(await repository.getCategories()).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'Mrożonki' })]),
      ),
    )

    await user.clear(newCategoryInput)
    await user.type(newCategoryInput, 'nabiał')
    await user.click(screen.getByRole('button', { name: strings.addItem }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      strings.categoryNameExists,
    )

    await user.click(
      screen.getByRole('button', { name: `${strings.edit} Pieczywo` }),
    )
    const inputs = screen.getAllByRole('textbox', {
      name: strings.categoryName,
    })
    await user.clear(inputs[1])
    await user.type(inputs[1], 'Wypieki')
    await user.click(screen.getByRole('button', { name: strings.saveCategory }))
    await waitFor(async () =>
      expect(await repository.getCategories()).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'Wypieki' })]),
      ),
    )

    expect(
      screen.getByRole('button', { name: strings.categoryProtectedName }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', {
        name: strings.deleteCategory(strings.otherCategory),
      }),
    ).toBeDisabled()
  })

  it('moves active products to Inne when deleting a category', async () => {
    const user = userEvent.setup()
    const categories = await repository.getCategories()
    const bread = categories.find((category) => category.name === 'Pieczywo')
    const other = categories.find(
      (category) => category.name === strings.otherCategory,
    )
    if (!bread || !other) {
      throw new Error('Expected seeded categories.')
    }

    await repository.upsertItem({
      ...baseItem,
      id: 'active-bread',
      categoryId: bread.id,
    })
    await repository.upsertItem({
      ...baseItem,
      id: 'deleted-bread',
      categoryId: bread.id,
      deletedAt: 10,
    })
    render(
      <CategoryManager
        open
        onClose={() => undefined}
        repository={repository}
      />,
    )

    await user.click(
      await screen.findByRole('button', {
        name: strings.deleteCategory(bread.name),
      }),
    )
    const confirmation = await screen.findByRole('dialog', {
      name: strings.categoryDeleteTitle(bread.name),
    })
    expect(confirmation).toHaveTextContent(
      strings.categoryDeleteConfirmation(bread.name, 1),
    )
    await user.click(
      within(confirmation).getByRole('button', { name: strings.delete }),
    )

    await waitFor(async () => {
      const savedCategories = await repository.getCategories()
      expect(
        savedCategories.find(({ id }) => id === bread.id)?.deletedAt,
      ).toEqual(expect.any(Number))
      const savedItems = await repository.getItems()
      expect(savedItems.find(({ id }) => id === 'active-bread')).toMatchObject({
        categoryId: other.id,
        deletedAt: null,
      })
      expect(savedItems.find(({ id }) => id === 'deleted-bread')).toMatchObject(
        {
          categoryId: bread.id,
          deletedAt: 10,
        },
      )
    })
  })

  it('changes category order with the up and down controls', async () => {
    const user = userEvent.setup()
    render(
      <CategoryManager
        open
        onClose={() => undefined}
        repository={repository}
      />,
    )
    const breadUpButton = await screen.findByRole('button', {
      name: strings.categoryMoveUp('Pieczywo'),
    })
    await user.click(breadUpButton)

    await waitFor(async () => {
      const categories = await repository.getCategories()
      const produce = categories.find(
        (category) => category.name === 'Warzywa i owoce',
      )
      const bread = categories.find((category) => category.name === 'Pieczywo')
      expect(bread?.order).toBeLessThan(produce?.order ?? -1)
    })

    const breadDownButton = screen.getByRole('button', {
      name: strings.categoryMoveDown('Pieczywo'),
    })
    await waitFor(() => expect(breadDownButton).toBeEnabled())
    await user.click(breadDownButton)
    await waitFor(async () => {
      const categories = await repository.getCategories()
      const produce = categories.find(
        (category) => category.name === 'Warzywa i owoce',
      )
      const bread = categories.find((category) => category.name === 'Pieczywo')
      expect(bread?.order).toBeGreaterThan(produce?.order ?? -1)
    })
  })
})
