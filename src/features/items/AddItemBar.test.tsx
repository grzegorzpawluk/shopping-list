import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShoppingListDatabase } from '../../data/db'
import { DexieRepository } from '../../data/dexieRepository'
import { AddItemBar } from './AddItemBar'

let database: ShoppingListDatabase
let repository: DexieRepository

beforeEach(() => {
  database = new ShoppingListDatabase(
    `shopping-list-add-item-${Date.now()}-${Math.random()}`,
  )
  repository = new DexieRepository(database)
})

afterEach(async () => {
  cleanup()
  await database.delete()
})

describe('AddItemBar', () => {
  it('shows a validation message and does not save a blank name', async () => {
    const user = userEvent.setup()
    render(<AddItemBar repository={repository} />)

    const submitButton = screen.getByRole('button', { name: 'Dodaj' })
    await waitFor(() => expect(submitButton).toBeEnabled())
    await user.click(submitButton)

    expect(screen.getByRole('alert')).toHaveTextContent('Podaj nazwę produktu.')
    await expect(repository.getItems()).resolves.toEqual([])
  })

  it('adds defaults with Enter and keeps focus in the name field', async () => {
    const user = userEvent.setup()
    render(<AddItemBar repository={repository} />)

    const nameInput = screen.getByRole('textbox', { name: 'Nazwa produktu' })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Dodaj' })).toBeEnabled(),
    )
    await user.type(nameInput, 'Mleko{Enter}')

    await waitFor(async () => {
      await expect(repository.getItems()).resolves.toHaveLength(1)
    })

    const [item] = await repository.getItems()
    const categories = await repository.getCategories()
    const otherCategory = categories.find(
      (category) => category.name === 'Inne',
    )
    if (!otherCategory) {
      throw new Error('The default "Inne" category was not seeded.')
    }

    expect(item).toMatchObject({
      name: 'Mleko',
      qty: 1,
      unit: 'szt',
      categoryId: otherCategory.id,
      checked: false,
      recurring: false,
      deletedAt: null,
    })
    expect(nameInput).toHaveValue('')
    expect(nameInput).toHaveFocus()
  })

  it('rejects a quantity that is not greater than zero', async () => {
    const user = userEvent.setup()
    render(<AddItemBar repository={repository} />)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Dodaj' })).toBeEnabled(),
    )

    await user.click(screen.getByRole('button', { name: 'Szczegóły produktu' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Ilość' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Ilość' }), '0')
    await user.type(
      screen.getByRole('textbox', { name: 'Nazwa produktu' }),
      'Mąka{Enter}',
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ilość musi być większa od zera.',
    )
    await expect(repository.getItems()).resolves.toEqual([])
  })

  it('uses the selected quantity, unit, and category', async () => {
    const user = userEvent.setup()
    render(<AddItemBar repository={repository} />)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Dodaj' })).toBeEnabled(),
    )

    await user.click(screen.getByRole('button', { name: 'Szczegóły produktu' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Ilość' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Ilość' }), '2.5')
    await user.selectOptions(screen.getByLabelText('Jednostka'), 'kg')

    const categories = await repository.getCategories()
    const dairyCategory = categories.find(
      (category) => category.name === 'Nabiał',
    )
    if (!dairyCategory) {
      throw new Error('The default "Nabiał" category was not seeded.')
    }
    await user.selectOptions(
      screen.getByLabelText('Kategoria'),
      dairyCategory.id,
    )

    await user.type(
      screen.getByRole('textbox', { name: 'Nazwa produktu' }),
      'Ser{Enter}',
    )

    await waitFor(async () => {
      await expect(repository.getItems()).resolves.toHaveLength(1)
    })
    await expect(repository.getItems()).resolves.toMatchObject([
      { name: 'Ser', qty: 2.5, unit: 'kg', categoryId: dairyCategory.id },
    ])
  })
})
