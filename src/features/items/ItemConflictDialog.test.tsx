import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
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
})
