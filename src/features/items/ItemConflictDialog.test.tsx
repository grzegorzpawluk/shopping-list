import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PendingItemConflict } from '../../data/pendingItemOutbox'
import type { Category, Item } from '../../data/types'
import { strings } from '../../lib/strings'
import { ItemConflictDialog } from './ItemConflictDialog'

afterEach(cleanup)

const category: Category = {
  id: 'category-1',
  name: 'Nabiał',
  order: 0,
  updatedAt: 1,
  deletedAt: null,
}

const produceCategory: Category = {
  id: 'category-2',
  name: 'Warzywa i owoce',
  order: 1,
  updatedAt: 1,
  deletedAt: null,
}

const serverItem: Item = {
  id: 'item-1',
  name: 'Mleko',
  qty: 2,
  unit: 'l',
  categoryId: category.id,
  checked: true,
  recurring: false,
  createdAt: 1,
  updatedAt: 2,
  deletedAt: null,
  revision: 3,
}

const conflict: PendingItemConflict = {
  operationId: 'operation-1',
  accountId: 'account-1',
  householdId: 'household-1',
  kind: 'updateItem',
  itemId: serverItem.id,
  changes: { qty: 5, checked: false },
  expectedRevision: 2,
  baseItem: { ...serverItem, qty: 1, checked: false, revision: 2 },
  intendedItem: { ...serverItem, qty: 5, checked: false, revision: 2 },
  serverItem,
  status: 'conflict',
  sequence: 1,
  createdAt: 1,
  lastAttemptAt: 2,
  lastErrorCode: 'failed-precondition',
}

function renderDialog(
  overrides: Partial<ComponentProps<typeof ItemConflictDialog>> = {},
) {
  const onKeepServer = vi.fn(async () => undefined)
  const onApplyMine = vi.fn(async () => undefined)
  const onApplyManual = vi.fn(async () => undefined)
  render(
    <ItemConflictDialog
      categories={[category]}
      conflicts={[conflict]}
      onApplyManual={onApplyManual}
      onApplyMine={onApplyMine}
      onClose={vi.fn()}
      onKeepServer={onKeepServer}
      open
      {...overrides}
    />,
  )
  return { onKeepServer, onApplyMine, onApplyManual }
}

function makeConflict(
  operationId: string,
  item: Partial<Item> & Pick<Item, 'name'>,
): PendingItemConflict {
  const intendedItem = {
    ...conflict.intendedItem,
    ...item,
    id: operationId,
  }
  const serverItem = {
    ...conflict.serverItem,
    id: operationId,
    name: item.name,
  }
  return {
    ...conflict,
    operationId,
    itemId: operationId,
    intendedItem,
    baseItem: { ...conflict.baseItem, id: operationId },
    serverItem,
  }
}

describe('ItemConflictDialog', () => {
  it('shows server and pending values and keep-server decision', async () => {
    const user = userEvent.setup()
    const handlers = renderDialog()

    expect(
      screen.getAllByText(strings.conflictServerVersion).length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText(strings.conflictPendingVersion).length,
    ).toBeGreaterThan(0)

    await user.click(
      screen.getByRole('button', { name: strings.conflictKeepServer }),
    )

    await waitFor(() =>
      expect(handlers.onKeepServer).toHaveBeenCalledWith(conflict),
    )
  })

  it('applies the pending version', async () => {
    const user = userEvent.setup()
    const handlers = renderDialog()

    await user.click(
      screen.getByRole('button', { name: strings.conflictApplyMine }),
    )

    await waitFor(() =>
      expect(handlers.onApplyMine).toHaveBeenCalledWith(conflict),
    )
  })

  it('allows manual field merge and save', async () => {
    const user = userEvent.setup()
    const handlers = renderDialog()

    await user.click(
      screen.getByRole('button', { name: strings.conflictManualTitle }),
    )
    const quantity = screen.getByRole('spinbutton', {
      name: strings.quantity,
    })
    await user.clear(quantity)
    await user.type(quantity, '7')

    await user.click(
      screen.getByRole('button', { name: strings.conflictApplyManual }),
    )

    await waitFor(() =>
      expect(handlers.onApplyManual).toHaveBeenCalledWith(
        conflict,
        expect.objectContaining({ qty: 7 }),
      ),
    )
  })

  it('shows multiple conflicts and supports navigation', async () => {
    const user = userEvent.setup()
    const second = {
      ...conflict,
      operationId: 'operation-2',
      itemId: 'item-2',
      intendedItem: { ...conflict.intendedItem, id: 'item-2', name: 'Ser' },
      serverItem: { ...serverItem, id: 'item-2', name: 'Ser' },
    }
    renderDialog({ conflicts: [conflict, second] })

    expect(screen.getByText(strings.conflictCount(2))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: strings.conflictNext }))
    expect(screen.getByText(/Ser/)).toBeInTheDocument()
  })

  it('starts a fresh manual resolution lifecycle for each queued conflict', async () => {
    const user = userEvent.setup()
    const first = makeConflict('operation-first', {
      name: 'Banany 🍌',
      qty: 2,
      unit: 'szt',
      categoryId: category.id,
      checked: true,
      recurring: true,
    })
    const second = makeConflict('operation-second', {
      name: 'Cebula czerwona',
      qty: 6,
      unit: 'kg',
      categoryId: produceCategory.id,
      checked: false,
      recurring: false,
    })
    const third = makeConflict('operation-third', {
      name: 'Jogurt',
      qty: 3,
      unit: 'opak',
      categoryId: category.id,
      checked: false,
      recurring: true,
    })
    const resolutions: Array<{ conflict: PendingItemConflict; item: Item }> = []

    function ConflictQueue() {
      const [queue, setQueue] = useState([first, second, third])
      return (
        <ItemConflictDialog
          categories={[category, produceCategory]}
          conflicts={queue}
          onApplyManual={async (resolvedConflict, manualItem) => {
            resolutions.push({ conflict: resolvedConflict, item: manualItem })
            setQueue((current) =>
              current.filter(
                ({ operationId }) =>
                  operationId !== resolvedConflict.operationId,
              ),
            )
          }}
          onApplyMine={async () => undefined}
          onClose={vi.fn()}
          onKeepServer={async () => undefined}
          open
        />
      )
    }

    render(<ConflictQueue />)
    await user.click(
      screen.getByRole('button', { name: strings.conflictManualTitle }),
    )
    const firstName = screen.getByRole('textbox', { name: strings.itemName })
    await user.clear(firstName)
    await user.type(firstName, 'Banany 🍌 ręcznie')
    await user.click(
      screen.getByRole('button', { name: strings.conflictApplyManual }),
    )

    await waitFor(() =>
      expect(screen.getByText(strings.conflictCount(2))).toBeInTheDocument(),
    )
    expect(
      screen.queryByRole('spinbutton', { name: strings.quantity }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.conflictManualTitle }),
    )

    expect(screen.getByRole('textbox', { name: strings.itemName })).toHaveValue(
      'Cebula czerwona',
    )
    expect(
      screen.getByRole('spinbutton', { name: strings.quantity }),
    ).toHaveValue(6)
    expect(screen.getByRole('combobox', { name: strings.unit })).toHaveValue(
      'kg',
    )
    expect(
      screen.getByRole('combobox', { name: strings.category }),
    ).toHaveValue(produceCategory.id)
    expect(
      screen.getByRole('checkbox', { name: strings.checked }),
    ).not.toBeChecked()
    expect(
      screen.getByRole('checkbox', { name: strings.recurring }),
    ).not.toBeChecked()

    await user.click(
      screen.getByRole('button', { name: strings.conflictApplyManual }),
    )
    await waitFor(() =>
      expect(screen.getByText(strings.conflictCount(1))).toBeInTheDocument(),
    )
    await user.click(
      screen.getByRole('button', { name: strings.conflictManualTitle }),
    )
    expect(screen.getByRole('textbox', { name: strings.itemName })).toHaveValue(
      'Jogurt',
    )
    expect(
      screen.getByRole('spinbutton', { name: strings.quantity }),
    ).toHaveValue(3)
    expect(screen.getByRole('combobox', { name: strings.unit })).toHaveValue(
      'opak',
    )
    expect(
      screen.getByRole('combobox', { name: strings.category }),
    ).toHaveValue(category.id)
    expect(
      screen.getByRole('checkbox', { name: strings.checked }),
    ).not.toBeChecked()
    expect(
      screen.getByRole('checkbox', { name: strings.recurring }),
    ).toBeChecked()
    expect(resolutions).toHaveLength(2)
    expect(resolutions[0].item.name).toBe('Banany 🍌 ręcznie')
    expect(resolutions[1].conflict.operationId).toBe(second.operationId)
  })

  it('clears validation errors and unsaved form state when navigating conflicts', async () => {
    const user = userEvent.setup()
    const first = makeConflict('operation-first', {
      name: 'Banany 🍌',
      qty: 2,
      categoryId: category.id,
      checked: true,
    })
    const second = makeConflict('operation-second', {
      name: 'Cebula czerwona',
      qty: 6,
      unit: 'kg',
      categoryId: produceCategory.id,
      checked: false,
      recurring: false,
    })
    renderDialog({
      categories: [category, produceCategory],
      conflicts: [first, second],
    })

    await user.click(
      screen.getByRole('button', { name: strings.conflictManualTitle }),
    )
    await user.clear(screen.getByRole('textbox', { name: strings.itemName }))
    await user.click(
      screen.getByRole('button', { name: strings.conflictApplyManual }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      strings.itemNameRequired,
    )
    await user.click(screen.getByRole('button', { name: strings.conflictNext }))

    expect(screen.queryByText(strings.itemNameRequired)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('spinbutton', { name: strings.quantity }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.conflictManualTitle }),
    )
    expect(screen.getByRole('textbox', { name: strings.itemName })).toHaveValue(
      'Cebula czerwona',
    )
    expect(
      screen.getByRole('combobox', { name: strings.category }),
    ).toHaveValue(produceCategory.id)
    expect(
      screen.getByRole('checkbox', { name: strings.checked }),
    ).not.toBeChecked()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
