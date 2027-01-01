import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShoppingListDatabase } from '../../data/db'
import { DexieRepository } from '../../data/dexieRepository'
import type { Item } from '../../data/types'
import { strings } from '../../lib/strings'
import { CreateItemModal } from './CreateItemModal'

let database: ShoppingListDatabase
let repository: DexieRepository

class FailingDexieRepository extends DexieRepository {
  override async upsertItem(): Promise<void> {
    throw new Error('Nie udało się zapisać produktu.')
  }
}

async function openAddDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: strings.addItemTitle }))
  await screen.findByRole('dialog', { name: strings.addItemTitle })
}

async function saveItem(overrides: Partial<Item> = {}): Promise<Item> {
  await repository.initialize()
  const categories = await repository.getCategories()
  const otherCategory = categories.find(
    (category) => category.name === strings.otherCategory,
  )
  if (!otherCategory) {
    throw new Error('The default "Inne" category was not seeded.')
  }

  const item: Item = {
    id: 'existing-item',
    name: 'Mleko',
    qty: 1,
    unit: 'l',
    categoryId: otherCategory.id,
    checked: false,
    recurring: false,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...overrides,
  }
  await repository.upsertItem(item)
  return item
}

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

describe('CreateItemModal', () => {
  it('uses product-specific names and search inputs to reduce autofill suggestions', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    const nameInput = screen.getByRole('searchbox', {
      name: strings.itemName,
    })
    const quantityInput = screen.getByRole('searchbox', {
      name: strings.quantity,
    })
    const unitSelect = screen.getByRole('combobox', { name: strings.unit })
    const categorySelect = screen.getByRole('combobox', {
      name: strings.category,
    })
    const recurringCheckbox = screen.getByRole('checkbox', {
      name: strings.recurring,
    })
    const form = nameInput.closest('form')

    expect(form).not.toHaveAttribute('autocomplete', 'off')
    expect(nameInput).toHaveAttribute('type', 'search')
    expect(nameInput).toHaveAttribute('enterkeyhint', 'done')
    expect(nameInput).toHaveAttribute('autocapitalize', 'sentences')
    expect(quantityInput).toHaveAttribute('type', 'search')
    expect(quantityInput).toHaveAttribute('inputmode', 'decimal')
    expect(quantityInput).toHaveAttribute('enterkeyhint', 'done')
    expect(quantityInput).toHaveAttribute('autocapitalize', 'sentences')
    expect(unitSelect).not.toHaveAttribute('autocomplete', 'off')
    expect(categorySelect).not.toHaveAttribute('autocomplete', 'off')
    expect(recurringCheckbox).not.toHaveAttribute('autocomplete', 'off')
    expect(nameInput).toHaveAttribute('name', 'productName')
    expect(quantityInput).toHaveAttribute('name', 'productQuantity')
    expect(unitSelect).toHaveAttribute('name', 'productUnit')
    expect(categorySelect).toHaveAttribute('name', 'productCategory')
    expect(recurringCheckbox).toHaveAttribute('name', 'productRecurring')
  })

  it('keeps entered data and the modal open after a save failure', async () => {
    const user = userEvent.setup()
    const failingRepository = new FailingDexieRepository(database)
    await failingRepository.initialize()
    render(<CreateItemModal repository={failingRepository} />)
    await openAddDialog(user)

    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      'Mleko',
    )
    await user.click(screen.getByRole('button', { name: strings.saveItem }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się zapisać produktu.',
    )
    expect(
      screen.getByRole('searchbox', { name: strings.itemName }),
    ).toHaveValue('Mleko')
    expect(
      screen.getByRole('dialog', { name: strings.addItemTitle }),
    ).toBeInTheDocument()
  })

  it('closes without saving when Zamknij is used', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      'Niezapisany',
    )
    const closeButtons = screen.getAllByRole('button', {
      name: strings.close,
    })
    const footerClose = closeButtons.find(
      (button) => button.textContent?.trim() === strings.close,
    )
    if (!footerClose) {
      throw new Error('Expected the footer close button.')
    }
    await user.click(footerClose)

    expect(
      screen.queryByRole('dialog', { name: strings.addItemTitle }),
    ).not.toBeInTheDocument()
    await expect(repository.getItems()).resolves.toEqual([])
  })

  it('shows a validation message and does not save a blank name', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    const submitButton = screen.getByRole('button', { name: 'Zapisz' })
    await waitFor(() => expect(submitButton).toBeEnabled())
    await user.click(submitButton)

    expect(screen.getByText(strings.itemNameRequired)).toBeInTheDocument()
    await expect(repository.getItems()).resolves.toEqual([])
  })

  it('shows and clears multiple field errors while preserving valid corrections', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    const nameInput = screen.getByRole('searchbox', {
      name: strings.itemName,
    })
    const quantityInput = screen.getByRole('searchbox', {
      name: strings.quantity,
    })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: strings.saveItem })).toBeEnabled(),
    )

    await user.clear(quantityInput)
    await user.type(quantityInput, '0')
    await user.click(screen.getByRole('button', { name: strings.saveItem }))

    expect(screen.getByText(strings.itemNameRequired)).toBeInTheDocument()
    expect(screen.getByText(strings.quantityInvalid)).toBeInTheDocument()
    expect(nameInput).toHaveAttribute('aria-invalid', 'true')
    expect(nameInput).toHaveAttribute(
      'aria-describedby',
      'product-form-name-error',
    )
    expect(quantityInput).toHaveAttribute('aria-invalid', 'true')
    expect(quantityInput).toHaveAttribute(
      'aria-describedby',
      'product-form-quantity-error',
    )
    await expect(repository.getItems()).resolves.toEqual([])

    await user.type(nameInput, 'Mleko')
    await user.clear(quantityInput)
    await user.type(quantityInput, '2')

    expect(
      screen.queryByText(strings.itemNameRequired),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(strings.quantityInvalid),
    ).not.toBeInTheDocument()
    expect(nameInput).not.toHaveAttribute('aria-invalid')
    expect(quantityInput).not.toHaveAttribute('aria-invalid')

    await user.click(screen.getByRole('button', { name: strings.saveItem }))
    await waitFor(async () => {
      await expect(repository.getItems()).resolves.toHaveLength(1)
    })
  })

  it('adds defaults with Enter and keeps focus in the name field', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    const nameInput = screen.getByRole('searchbox', {
      name: 'Nazwa produktu',
    })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Zapisz' })).toBeEnabled(),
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
    expect(
      screen.getByRole('dialog', { name: strings.addItemTitle }),
    ).toBeInTheDocument()
  })

  it('creates recurring products and preserves recurring choice for the next product', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    const recurringCheckbox = screen.getByRole('checkbox', {
      name: strings.recurring,
    })
    expect(recurringCheckbox).toBeVisible()
    await user.click(recurringCheckbox)
    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      'Chleb{Enter}',
    )

    await waitFor(async () => {
      expect(await repository.getItems()).toEqual([
        expect.objectContaining({ name: 'Chleb', recurring: true }),
      ])
    })
    expect(recurringCheckbox).toBeChecked()

    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      'Mleko{Enter}',
    )
    await waitFor(async () => {
      expect(await repository.getItems()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'Chleb', recurring: true }),
          expect.objectContaining({ name: 'Mleko', recurring: true }),
        ]),
      )
    })
  })

  it('rejects a quantity that is not greater than zero', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Zapisz' })).toBeEnabled(),
    )

    await user.clear(screen.getByRole('searchbox', { name: 'Ilość' }))
    await user.type(screen.getByRole('searchbox', { name: 'Ilość' }), '0')
    await user.type(
      screen.getByRole('searchbox', { name: 'Nazwa produktu' }),
      'Mąka{Enter}',
    )

    expect(screen.getByText(strings.quantityInvalid)).toBeInTheDocument()
    await expect(repository.getItems()).resolves.toEqual([])
  })

  it('uses the selected quantity, unit, and category', async () => {
    const user = userEvent.setup()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Zapisz' })).toBeEnabled(),
    )

    await user.clear(screen.getByRole('searchbox', { name: 'Ilość' }))
    await user.type(screen.getByRole('searchbox', { name: 'Ilość' }), '2.5')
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
      screen.getByRole('searchbox', { name: 'Nazwa produktu' }),
      'Ser{Enter}',
    )

    await waitFor(async () => {
      await expect(repository.getItems()).resolves.toHaveLength(1)
    })
    await expect(repository.getItems()).resolves.toMatchObject([
      { name: 'Ser', qty: 2.5, unit: 'kg', categoryId: dairyCategory.id },
    ])
  })

  it('restores and merges a purchased duplicate, with undo', async () => {
    const user = userEvent.setup()
    const existing = await saveItem({ checked: true })
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: strings.saveItem }),
      ).toBeEnabled(),
    )
    await user.clear(screen.getByRole('searchbox', { name: strings.quantity }))
    await user.type(
      screen.getByRole('searchbox', { name: strings.quantity }),
      '2',
    )
    await user.selectOptions(screen.getByLabelText(strings.unit), 'l')
    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      ' mleko  {Enter}',
    )

    expect(
      await screen.findByRole('dialog', {
        name: strings.duplicateTitle(
          existing.name,
          existing.qty,
          existing.unit,
        ),
      }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.restoreAndMerge }),
    )
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: existing.id, qty: 3, checked: false, deletedAt: null },
      ]),
    )

    await user.click(screen.getByRole('button', { name: strings.undo }))
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: existing.id, qty: 1, checked: true, deletedAt: null },
      ]),
    )
  })

  it('offers keeping a similar product separate and preserves its original name', async () => {
    const user = userEvent.setup()
    await saveItem({ name: 'Masło', unit: 'szt' })
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: strings.saveItem }),
      ).toBeEnabled(),
    )
    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      'Masło jeśli na promocji{Enter}',
    )

    expect(
      await screen.findByText(
        strings.duplicateSuggestion('Masło jeśli na promocji'),
      ),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.addSeparately }),
    )

    await waitFor(async () => {
      const savedItems = await repository.getItems()
      expect(savedItems).toHaveLength(2)
      expect(savedItems).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'Masło jeśli na promocji' }),
        ]),
      )
    })
  })

  it('offers adding separately without summing incomparable units', async () => {
    const user = userEvent.setup()
    await saveItem({ unit: 'kg' })
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: strings.saveItem }),
      ).toBeEnabled(),
    )
    await user.selectOptions(screen.getByLabelText(strings.unit), 'szt')
    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      'mleko{Enter}',
    )

    expect(
      await screen.findByText(strings.duplicateIncompatibleUnits('szt', 'kg')),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: strings.addToExisting }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.addSeparately }),
    )
    await waitFor(async () => {
      const savedItems = await repository.getItems()
      expect(savedItems).toHaveLength(2)
      expect(savedItems.find(({ id }) => id === 'existing-item')).toMatchObject(
        { qty: 1, unit: 'kg', deletedAt: null },
      )
      expect(savedItems.find(({ id }) => id !== 'existing-item')).toMatchObject(
        { name: 'mleko', qty: 1, unit: 'szt', deletedAt: null },
      )
    })
  })

  it('converts an incoming quantity to the existing unit before merging', async () => {
    const user = userEvent.setup()
    const existing = await saveItem({ qty: 1, unit: 'kg' })
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: strings.saveItem }),
      ).toBeEnabled(),
    )
    await user.clear(screen.getByRole('searchbox', { name: strings.quantity }))
    await user.type(
      screen.getByRole('searchbox', { name: strings.quantity }),
      '500',
    )
    await user.selectOptions(screen.getByLabelText(strings.unit), 'g')
    await user.type(
      screen.getByRole('searchbox', { name: strings.itemName }),
      'Mleko{Enter}',
    )

    expect(
      await screen.findByText(strings.duplicateCombinedQuantity(1.5, 'kg')),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.addToExisting }),
    )
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: existing.id, qty: 1.5, unit: 'kg' },
      ]),
    )
  })

  it('cancels duplicate resolution without writing the incoming product', async () => {
    const user = userEvent.setup()
    const existing = await saveItem()
    render(<CreateItemModal repository={repository} />)
    await openAddDialog(user)

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: strings.saveItem }),
      ).toBeEnabled(),
    )
    await user.selectOptions(screen.getByLabelText(strings.unit), existing.unit)
    const nameInput = screen.getByRole('searchbox', {
      name: strings.itemName,
    })
    await user.type(nameInput, 'mleko{Enter}')

    expect(
      await screen.findByRole('dialog', {
        name: strings.duplicateTitle(
          existing.name,
          existing.qty,
          existing.unit,
        ),
      }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: strings.cancel }))

    expect(
      screen.queryByRole('dialog', {
        name: strings.duplicateTitle(
          existing.name,
          existing.qty,
          existing.unit,
        ),
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('dialog', { name: strings.addItemTitle }),
    ).toBeInTheDocument()
    expect(nameInput).toHaveValue('mleko')
    await expect(repository.getItems()).resolves.toHaveLength(1)
  })
})
