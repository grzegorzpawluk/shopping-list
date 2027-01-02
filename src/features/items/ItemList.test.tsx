import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ShoppingListDatabase } from '../../data/db'
import { DexieRepository } from '../../data/dexieRepository'
import { FirestoreRepository } from '../../data/firestoreRepository'
import type { Item } from '../../data/types'
import { strings } from '../../lib/strings'
import { useAuth } from '../sync/useAuth'
import { ItemList } from './ItemList'

vi.mock('../sync/useAuth', () => ({
  useAuth: vi.fn(),
}))

let database: ShoppingListDatabase
let repository: DexieRepository
let authState: ReturnType<typeof useAuth>

const baseItem: Item = {
  id: 'item-1',
  name: 'Mleko',
  qty: 1,
  unit: 'l',
  categoryId: 'category-1',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
}

function createLocalAuthState(): ReturnType<typeof useAuth> {
  return {
    status: 'local',
    user: null,
    error: null,
    isBusy: false,
    isWaitingForSync: false,
    clearError: vi.fn(),
    signInWithGoogle: vi.fn(async () => undefined),
    signOut: vi.fn(async () => true),
  }
}

async function saveItem(overrides: Partial<Item> = {}): Promise<Item> {
  const categories = await repository.getCategories()
  const otherCategory = categories.find(
    (category) => category.name === strings.otherCategory,
  )
  if (!otherCategory) {
    throw new Error('The default "Inne" category was not seeded.')
  }

  const nextItem = {
    ...baseItem,
    ...overrides,
    categoryId: otherCategory.id,
  }
  await repository.upsertItem(nextItem)
  return nextItem
}

class SlowDexieRepository extends DexieRepository {
  override async upsertItem(nextItem: Item): Promise<void> {
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 150)
    })
    await super.upsertItem(nextItem)
  }
}

class SharedDexieRepository extends FirestoreRepository {
  private readonly localRepository: DexieRepository

  constructor(localRepository: DexieRepository) {
    super({} as never, 'test-household')
    this.localRepository = localRepository
  }

  override initialize() {
    return this.localRepository.initialize()
  }

  override getItems() {
    return this.localRepository.getItems()
  }

  override getCategories() {
    return this.localRepository.getCategories()
  }

  override subscribeItems(
    callback: (items: Item[]) => void,
    onError: (error: unknown) => void,
  ) {
    return this.localRepository.subscribeItems(callback, onError)
  }

  override subscribeCategories(
    callback: Parameters<DexieRepository['subscribeCategories']>[0],
    onError: Parameters<DexieRepository['subscribeCategories']>[1],
  ) {
    return this.localRepository.subscribeCategories(callback, onError)
  }

  override upsertItem(item: Item) {
    return this.localRepository.upsertItem(item)
  }

  override updateItem(
    id: string,
    changes: Parameters<DexieRepository['updateItem']>[1],
    expectedRevision: number,
  ) {
    return this.localRepository.updateItem(id, changes, expectedRevision)
  }

  override updateItems(updates: Parameters<DexieRepository['updateItems']>[0]) {
    return this.localRepository.updateItems(updates)
  }

  override mergeItems(keepId: string, removeId: string) {
    return this.localRepository.mergeItems(keepId, removeId)
  }

  override softDeleteItem(id: string, expectedRevision: number) {
    return this.localRepository.softDeleteItem(id, expectedRevision)
  }

  override upsertCategory(
    category: Parameters<DexieRepository['upsertCategory']>[0],
  ) {
    return this.localRepository.upsertCategory(category)
  }

  override softDeleteCategory(id: string) {
    return this.localRepository.softDeleteCategory(id)
  }

  override bulkApply(changes: Parameters<DexieRepository['bulkApply']>[0]) {
    return this.localRepository.bulkApply(changes)
  }
}

beforeEach(async () => {
  authState = createLocalAuthState()
  vi.mocked(useAuth).mockReturnValue(authState)
  database = new ShoppingListDatabase(
    `shopping-list-items-${Date.now()}-${Math.random()}`,
  )
  repository = new DexieRepository(database)
  await repository.initialize()
})

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await database.delete()
})

describe('ItemList', () => {
  it('keeps products visible when their category is missing from the snapshot', async () => {
    const item = {
      ...baseItem,
      id: 'item-with-unavailable-category',
      name: 'Produkt bez kategorii',
      categoryId: 'category-not-in-snapshot',
    }
    await repository.upsertItem(item)

    render(<ItemList repository={repository} />)

    expect(
      await screen.findByRole('checkbox', {
        name: strings.markAsBought(item.name),
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /Nieznana kategoria/ }),
    ).toBeInTheDocument()
  })

  it('shows local account details and opens the Google sign-in dialog from the menu', async () => {
    const user = userEvent.setup()
    render(<ItemList repository={repository} />)
    await screen.findByText(strings.emptyList)

    await user.click(screen.getByRole('button', { name: strings.moreActions }))
    expect(screen.getByText(strings.localListLabel)).toBeInTheDocument()
    expect(screen.getByText(strings.localListLabel)).toBeInTheDocument()
    expect(
      screen.getByText(strings.sharedListLocalDescription),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: strings.signIn }))
    expect(
      screen.getByRole('dialog', { name: strings.enableSharedListTitle }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(strings.sharedListLoginDescription),
    ).toBeInTheDocument()
    expect(
      screen.getByText(strings.sharedListLocalUseDescription),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: strings.continueWithGoogle }),
    )
    expect(authState.signInWithGoogle).toHaveBeenCalledOnce()
  })

  it('keeps an access-denied message visible and allows continuing with local data', async () => {
    const user = userEvent.setup()
    const existingItem = await saveItem()
    const clearError = vi.fn()
    authState = { ...authState, clearError }
    vi.mocked(useAuth).mockReturnValue(authState)
    const { rerender } = render(<ItemList repository={repository} />)

    await screen.findByText(existingItem.name)
    await user.click(screen.getByRole('button', { name: strings.moreActions }))
    await user.click(screen.getByRole('button', { name: strings.signIn }))
    authState = { ...authState, error: strings.authNotAllowed }
    vi.mocked(useAuth).mockReturnValue(authState)
    rerender(<ItemList repository={repository} />)

    expect(
      screen.getByRole('dialog', { name: strings.authAccessDeniedTitle }),
    ).toBeInTheDocument()
    expect(screen.getByText(strings.authAccessDeniedMessage)).toHaveAttribute(
      'role',
      'alert',
    )
    expect(
      screen.getByText(strings.authAccessDeniedLocalDescription),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: strings.chooseAnotherGoogleAccount,
      }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', {
        name: strings.chooseAnotherGoogleAccount,
      }),
    )
    expect(authState.signInWithGoogle).toHaveBeenCalledOnce()

    const clearErrorCallsBeforeContinue = clearError.mock.calls.length
    await user.click(
      screen.getByRole('button', { name: strings.continueLocally }),
    )

    expect(
      screen.queryByRole('dialog', { name: strings.authAccessDeniedTitle }),
    ).not.toBeInTheDocument()
    expect(clearError).toHaveBeenCalledTimes(clearErrorCallsBeforeContinue + 1)
    expect(await repository.getItems()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: existingItem.id, deletedAt: null }),
      ]),
    )
  })

  it('does not present a network error as an access denial', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<ItemList repository={repository} />)

    await screen.findByText(strings.emptyList)
    await user.click(screen.getByRole('button', { name: strings.moreActions }))
    await user.click(screen.getByRole('button', { name: strings.signIn }))
    authState = {
      ...authState,
      error: strings.authVerificationUnavailable,
    }
    vi.mocked(useAuth).mockReturnValue(authState)
    rerender(<ItemList repository={repository} />)

    expect(
      screen.getByRole('dialog', { name: strings.enableSharedListTitle }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('dialog', { name: strings.authAccessDeniedTitle }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: strings.continueLocally }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      strings.authVerificationUnavailable,
    )
  })

  it('proposes merging synchronized duplicates and applies the merge only after confirmation', async () => {
    const user = userEvent.setup()
    const keep = await saveItem({
      id: 'duplicate-keep',
      name: 'Mleko',
      qty: 1,
      unit: 'l',
      createdAt: 1,
    })
    const remove = await saveItem({
      id: 'duplicate-remove',
      name: 'Mleko',
      qty: 500,
      unit: 'ml',
      categoryId: keep.categoryId,
      createdAt: 2,
    })
    render(<ItemList repository={new SharedDexieRepository(repository)} />)

    await screen.findByRole('dialog', {
      name: strings.duplicateTitle(keep.name, keep.qty, keep.unit),
    })
    expect(await repository.getItems()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: keep.id,
          deletedAt: null,
          qty: keep.qty,
        }),
        expect.objectContaining({
          id: remove.id,
          deletedAt: null,
          qty: remove.qty,
        }),
      ]),
    )

    await user.click(
      screen.getByRole('button', { name: strings.mergeProducts }),
    )

    await waitFor(async () => {
      const savedItems = await repository.getItems()
      expect(savedItems.find(({ id }) => id === keep.id)).toMatchObject({
        qty: 1.5,
        checked: false,
        deletedAt: null,
      })
      expect(savedItems.find(({ id }) => id === remove.id)?.deletedAt).toEqual(
        expect.any(Number),
      )
    })
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', {
          name: strings.duplicateTitle(keep.name, keep.qty, keep.unit),
        }),
      ).not.toBeInTheDocument(),
    )
  })

  it('does not reopen duplicate prompts for local items explicitly kept separate', async () => {
    const first = await saveItem({
      id: 'local-duplicate-1',
      name: 'Mleko',
      createdAt: 1,
    })
    await saveItem({
      id: 'local-duplicate-2',
      name: 'mleko',
      createdAt: 2,
    })
    render(<ItemList repository={repository} />)

    await screen.findByRole('checkbox', {
      name: strings.markAsBought(first.name),
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps duplicates separate when dismissed and allows retry after merge failure', async () => {
    const user = userEvent.setup()
    const keep = await saveItem({
      id: 'retry-keep',
      name: 'Chleb',
      qty: 1,
      createdAt: 1,
    })
    const remove = await saveItem({
      id: 'retry-remove',
      name: ' chleb ',
      qty: 2,
      createdAt: 2,
    })
    const sharedRepository = new SharedDexieRepository(repository)
    const mergeItems = sharedRepository.mergeItems.bind(sharedRepository)
    const merge = vi
      .spyOn(sharedRepository, 'mergeItems')
      .mockRejectedValueOnce(new Error('Spróbuj ponownie.'))
      .mockImplementation(mergeItems)
    render(<ItemList repository={sharedRepository} />)

    await screen.findByRole('dialog', {
      name: strings.duplicateTitle(keep.name, keep.qty, keep.unit),
    })
    await user.click(
      screen.getByRole('button', { name: strings.mergeProducts }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Spróbuj ponownie.',
    )
    await user.click(
      screen.getByRole('button', { name: strings.mergeProducts }),
    )
    await waitFor(async () =>
      expect(
        (await repository.getItems()).find(({ id }) => id === remove.id)
          ?.deletedAt,
      ).toEqual(expect.any(Number)),
    )
    expect(merge).toHaveBeenCalledTimes(2)

    const cancelKeep = await saveItem({
      id: 'cancel-keep',
      name: 'Cebula',
      qty: 1,
      createdAt: 3,
    })
    const cancelRemove = await saveItem({
      id: 'cancel-remove',
      name: ' cebula ',
      qty: 2,
      createdAt: 4,
    })
    await screen.findByRole('dialog', {
      name: strings.duplicateTitle(
        cancelKeep.name,
        cancelKeep.qty,
        cancelKeep.unit,
      ),
    })
    await user.click(screen.getByRole('button', { name: strings.cancel }))
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', {
          name: strings.duplicateTitle(
            cancelKeep.name,
            cancelKeep.qty,
            cancelKeep.unit,
          ),
        }),
      ).not.toBeInTheDocument(),
    )
    await expect(repository.getItems()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: cancelKeep.id, deletedAt: null }),
        expect.objectContaining({ id: cancelRemove.id, deletedAt: null }),
      ]),
    )

    const nextKeep = await saveItem({
      id: 'separate-keep',
      name: 'Jabłko',
      qty: 1,
      createdAt: 5,
    })
    const nextRemove = await saveItem({
      id: 'separate-remove',
      name: 'JABŁKO',
      qty: 2,
      createdAt: 6,
    })
    await screen.findByRole('dialog', {
      name: strings.duplicateTitle(nextKeep.name, nextKeep.qty, nextKeep.unit),
    })
    await user.click(
      screen.getByRole('button', { name: strings.duplicateKeepSeparate }),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', {
          name: strings.duplicateTitle(
            nextKeep.name,
            nextKeep.qty,
            nextKeep.unit,
          ),
        }),
      ).not.toBeInTheDocument(),
    )
    await expect(repository.getItems()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: nextKeep.id, deletedAt: null }),
        expect.objectContaining({ id: nextRemove.id, deletedAt: null }),
      ]),
    )
  })

  it('patches only the edited product fields', async () => {
    const user = userEvent.setup()
    const item = await saveItem({ name: 'Kawa', qty: 1 })
    const updateItem = vi.spyOn(repository, 'updateItem')
    render(<ItemList repository={repository} />)

    await user.click(
      await screen.findByRole('button', { name: strings.editItem(item.name) }),
    )
    const quantity = screen.getByRole('searchbox', { name: strings.quantity })
    await user.clear(quantity)
    await user.type(quantity, '3')
    await user.click(screen.getByRole('button', { name: strings.saveItem }))

    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith(
        item.id,
        { qty: 3 },
        item.revision ?? 1,
        expect.objectContaining({ id: item.id }),
      ),
    )
    await expect(repository.getItems()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: item.id, name: item.name, qty: 3 }),
      ]),
    )
  })

  it('shows an authenticated account as local until the shared repository exists', async () => {
    const user = userEvent.setup()
    authState = {
      status: 'authenticated',
      user: {
        email: 'owner@example.test',
        uid: 'owner-uid',
        householdId: 'household-1',
      },
      error: null,
      isBusy: false,
      isWaitingForSync: false,
      clearError: vi.fn(),
      signInWithGoogle: vi.fn(async () => undefined),
      signOut: vi.fn(async () => true),
    }
    vi.mocked(useAuth).mockReturnValue(authState)
    render(<ItemList repository={repository} />)
    await screen.findByText(strings.emptyList)

    await user.click(screen.getByRole('button', { name: strings.moreActions }))
    expect(screen.getByText('owner@example.test')).toBeInTheDocument()
    expect(screen.getByText(strings.localListLabel)).toBeInTheDocument()
    expect(screen.getByText(strings.sharedList)).toBeInTheDocument()
    expect(
      screen.getByText(strings.authSignedInLocalNotice),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: strings.signOut }))
    expect(
      screen.getByRole('dialog', { name: strings.signOutConfirmationTitle }),
    ).toBeInTheDocument()
    expect(screen.getByText(strings.signOutConfirmation)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: strings.signOut }))

    await waitFor(() => {
      expect(authState.signOut).toHaveBeenCalledOnce()
      expect(
        screen.queryByRole('dialog', {
          name: strings.signOutConfirmationTitle,
        }),
      ).not.toBeInTheDocument()
    })
  })

  it('lets the user cancel a sign-out while Firestore is waiting to sync', async () => {
    const user = userEvent.setup()
    let signOutSignal: AbortSignal | undefined
    authState = {
      status: 'authenticated',
      user: {
        email: 'owner@example.test',
        uid: 'owner-uid',
        householdId: 'household-1',
      },
      error: null,
      isBusy: false,
      isWaitingForSync: false,
      clearError: vi.fn(),
      signInWithGoogle: vi.fn(async () => undefined),
      signOut: vi.fn(
        (signal?: AbortSignal) =>
          new Promise<boolean>((resolve) => {
            signOutSignal = signal
            signal?.addEventListener('abort', () => resolve(false), {
              once: true,
            })
          }),
      ),
    }
    vi.mocked(useAuth).mockReturnValue(authState)
    const { rerender } = render(<ItemList repository={repository} />)
    await screen.findByText(strings.emptyList)

    await user.click(screen.getByRole('button', { name: strings.moreActions }))
    await user.click(screen.getByRole('button', { name: strings.signOut }))
    await user.click(screen.getByRole('button', { name: strings.signOut }))

    await waitFor(() => expect(signOutSignal).toBeDefined())
    authState = { ...authState, isBusy: true, isWaitingForSync: true }
    vi.mocked(useAuth).mockReturnValue(authState)
    rerender(<ItemList repository={repository} />)

    await user.click(screen.getByRole('button', { name: strings.cancel }))

    expect(signOutSignal?.aborted).toBe(true)
    expect(
      screen.queryByRole('dialog', { name: strings.signOutConfirmationTitle }),
    ).not.toBeInTheDocument()
  })

  it('shows an empty state when there are no active products', async () => {
    render(<ItemList repository={repository} />)

    expect(await screen.findByText(strings.emptyList)).toBeInTheDocument()
  })

  it('collapses and expands all categories without disabling individual controls', async () => {
    const user = userEvent.setup()
    const categories = await repository.getCategories()
    const dairy = categories.find((category) => category.name === 'Nabiał')
    const produce = categories.find(
      (category) => category.name === 'Warzywa i owoce',
    )
    if (!dairy || !produce) {
      throw new Error('Expected seeded categories.')
    }

    await repository.upsertItem({
      ...baseItem,
      id: 'dairy-item',
      name: 'Mleko',
      categoryId: dairy.id,
    })
    await repository.upsertItem({
      ...baseItem,
      id: 'produce-item',
      name: 'Jabłko',
      categoryId: produce.id,
    })

    render(<ItemList repository={repository} />)
    const dairyHeading = await screen.findByRole('button', { name: /Nabiał/ })
    const produceHeading = screen.getByRole('button', {
      name: /Warzywa i owoce/,
    })

    await user.click(
      screen.getByRole('button', { name: strings.collapseAllCategories }),
    )
    expect(dairyHeading).toHaveAttribute('aria-expanded', 'false')
    expect(produceHeading).toHaveAttribute('aria-expanded', 'false')

    await user.click(dairyHeading)
    expect(dairyHeading).toHaveAttribute('aria-expanded', 'true')
    expect(produceHeading).toHaveAttribute('aria-expanded', 'false')

    await user.click(
      screen.getByRole('button', { name: strings.collapseAllCategories }),
    )
    expect(dairyHeading).toHaveAttribute('aria-expanded', 'false')
    expect(produceHeading).toHaveAttribute('aria-expanded', 'false')

    await user.click(
      screen.getByRole('button', { name: strings.expandAllCategories }),
    )
    expect(dairyHeading).toHaveAttribute('aria-expanded', 'true')
    expect(produceHeading).toHaveAttribute('aria-expanded', 'true')
  })

  it('groups products with counts, keeps purchased products last, and collapses sections', async () => {
    const user = userEvent.setup()
    const categories = await repository.getCategories()
    const dairy = categories.find((category) => category.name === 'Nabiał')
    const produce = categories.find(
      (category) => category.name === 'Warzywa i owoce',
    )
    if (!dairy || !produce) {
      throw new Error('Expected seeded categories.')
    }

    await repository.upsertItem({
      ...baseItem,
      id: 'item-first',
      name: 'Zmywak',
      categoryId: dairy.id,
    })
    await repository.upsertItem({
      ...baseItem,
      id: 'item-second',
      name: 'Jajka',
      categoryId: dairy.id,
      createdAt: 2,
    })
    await repository.upsertItem({
      ...baseItem,
      id: 'item-checked',
      name: 'Mleko',
      categoryId: dairy.id,
      checked: true,
    })
    await repository.upsertItem({
      ...baseItem,
      id: 'item-produce',
      name: 'Jabłko',
      categoryId: produce.id,
    })

    render(<ItemList repository={repository} />)
    const dairySection = await screen.findByRole('button', {
      name: /Nabiał/,
    })
    expect(screen.getByText('1/3 kupione')).toBeInTheDocument()

    const headings = screen.getAllByRole('heading', { level: 3 })
    expect(headings[0]).toHaveTextContent('Warzywa i owoce')
    expect(headings[1]).toHaveTextContent('Nabiał')
    const dairyList = screen.getByRole('list', {
      name: `Nabiał — ${strings.itemsList}`,
    })
    expect(
      within(dairyList)
        .getAllByRole('checkbox')
        .map((checkbox) => checkbox.getAttribute('aria-label')),
    ).toEqual([
      strings.markAsBought('Jajka'),
      strings.markAsBought('Zmywak'),
      strings.markAsToBuy('Mleko'),
    ])

    await user.click(dairySection)
    expect(dairySection).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('checkbox', {
        name: strings.markAsToBuy('Mleko'),
      }),
    ).not.toBeInTheDocument()
  })

  it('combines accent-insensitive search with the purchased filter', async () => {
    const user = userEvent.setup()
    const categories = await repository.getCategories()
    const dairy = categories.find((category) => category.name === 'Nabiał')
    if (!dairy) {
      throw new Error('The default "Nabiał" category was not seeded.')
    }
    await repository.upsertItem({
      ...baseItem,
      id: 'item-milk',
      name: 'Mléko',
      categoryId: dairy.id,
      checked: true,
    })
    await repository.upsertItem({
      ...baseItem,
      id: 'item-flour',
      name: 'Mąka',
      categoryId: dairy.id,
    })

    render(<ItemList repository={repository} />)
    const search = await screen.findByRole('searchbox', {
      name: strings.searchItems,
    })
    await user.type(search, 'mleko')

    expect(
      screen.getByRole('checkbox', {
        name: strings.markAsToBuy('Mléko'),
      }),
    ).toBeChecked()
    expect(
      screen.queryByRole('checkbox', { name: strings.markAsBought('Mąka') }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: strings.filterToBuy }))
    expect(screen.getByText(strings.noMatchingItems)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: strings.filterBought }))
    expect(
      screen.getByRole('checkbox', {
        name: strings.markAsToBuy('Mléko'),
      }),
    ).toBeChecked()
  })

  it.each([
    [
      'nameAsc',
      [
        strings.markAsBought('Jabłko'),
        strings.markAsBought('Mąka'),
        strings.markAsBought('Zmywak'),
        strings.markAsToBuy('A Mleko'),
      ],
    ],
    [
      'nameDesc',
      [
        strings.markAsBought('Zmywak'),
        strings.markAsBought('Mąka'),
        strings.markAsBought('Jabłko'),
        strings.markAsToBuy('A Mleko'),
      ],
    ],
    [
      'createdAtAsc',
      [
        strings.markAsBought('Jabłko'),
        strings.markAsBought('Mąka'),
        strings.markAsBought('Zmywak'),
        strings.markAsToBuy('A Mleko'),
      ],
    ],
    [
      'createdAtDesc',
      [
        strings.markAsBought('Zmywak'),
        strings.markAsBought('Mąka'),
        strings.markAsBought('Jabłko'),
        strings.markAsToBuy('A Mleko'),
      ],
    ],
  ] as const)(
    'shows one global list sorted by %s without category headings',
    async (sortMode, expectedLabels) => {
      const user = userEvent.setup()
      const categories = await repository.getCategories()
      const dairy = categories.find((category) => category.name === 'Nabiał')
      const produce = categories.find(
        (category) => category.name === 'Warzywa i owoce',
      )
      if (!dairy || !produce) {
        throw new Error('Expected seeded categories.')
      }

      await repository.upsertItem({
        ...baseItem,
        id: 'item-z',
        name: 'Zmywak',
        categoryId: dairy.id,
        createdAt: 30,
      })
      await repository.upsertItem({
        ...baseItem,
        id: 'item-a',
        name: 'Jabłko',
        categoryId: produce.id,
        createdAt: 10,
      })
      await repository.upsertItem({
        ...baseItem,
        id: 'item-bought',
        name: 'A Mleko',
        categoryId: dairy.id,
        checked: true,
        createdAt: 40,
      })
      await repository.upsertItem({
        ...baseItem,
        id: 'item-flour',
        name: 'Mąka',
        categoryId: produce.id,
        createdAt: 20,
      })

      render(<ItemList repository={repository} />)
      await screen.findByRole('checkbox', {
        name: strings.markAsBought('Zmywak'),
      })
      await user.selectOptions(
        screen.getByRole('combobox', { name: strings.sortBy }),
        sortMode,
      )

      const globalList = screen.getByRole('list', { name: strings.itemsList })
      expect(
        within(globalList)
          .getAllByRole('checkbox')
          .map((checkbox) => checkbox.getAttribute('aria-label')),
      ).toEqual(expectedLabels)
      expect(
        screen.queryByRole('heading', { level: 3 }),
      ).not.toBeInTheDocument()
    },
  )

  it('sorts products by name ascending within category sections by default', async () => {
    const categories = await repository.getCategories()
    const dairy = categories.find((category) => category.name === 'Nabiał')
    if (!dairy) throw new Error('Expected seeded dairy category.')

    await repository.upsertItem({
      ...baseItem,
      id: 'item-z',
      name: 'Zmywak',
      categoryId: dairy.id,
    })
    await repository.upsertItem({
      ...baseItem,
      id: 'item-a',
      name: 'Jogurt',
      categoryId: dairy.id,
    })

    render(<ItemList repository={repository} />)
    const list = await screen.findByRole('list', {
      name: `Nabiał — ${strings.itemsList}`,
    })
    expect(
      within(list)
        .getAllByRole('checkbox')
        .map((checkbox) => checkbox.getAttribute('aria-label')),
    ).toEqual([strings.markAsBought('Jogurt'), strings.markAsBought('Zmywak')])
  })

  it('toggles a product and restores its checked state after remount', async () => {
    const user = userEvent.setup()
    const item = await saveItem()
    const firstRender = render(<ItemList repository={repository} />)
    const checkbox = await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })

    expect(screen.getByText('1 l')).toBeInTheDocument()
    await user.click(checkbox)
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: item.id, checked: true },
      ]),
    )

    expect(checkbox).toBeChecked()
    expect(screen.getByText(item.name)).toHaveClass('line-through')
    expect(screen.getByRole('listitem')).toHaveClass('bg-slate-100')

    firstRender.unmount()
    render(<ItemList repository={repository} />)

    expect(
      await screen.findByRole('checkbox', {
        name: strings.markAsToBuy(item.name),
      }),
    ).toBeChecked()
  })

  it('shows the checked state within 100 ms while persistence is pending', async () => {
    const item = await saveItem()
    const slowRepository = new SlowDexieRepository(database)
    render(<ItemList repository={slowRepository} />)
    const checkbox = await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })

    const start = performance.now()
    fireEvent.click(checkbox)

    expect(checkbox).toBeChecked()
    expect(performance.now() - start).toBeLessThan(100)
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: item.id, checked: true },
      ]),
    )
  })

  it('changes quantity and does not decrement below one', async () => {
    const user = userEvent.setup()
    const item = await saveItem()
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })

    await user.click(
      screen.getByRole('button', {
        name: strings.increaseQuantity(item.name),
      }),
    )
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: item.id, qty: 2 },
      ]),
    )
    expect(await screen.findByText('2 l')).toBeInTheDocument()

    const decreaseButton = screen.getByRole('button', {
      name: strings.decreaseQuantity(item.name),
    })
    await user.click(decreaseButton)
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: item.id, qty: 1 },
      ]),
    )
    await waitFor(() => expect(decreaseButton).toBeDisabled())
  })

  it('validates and saves all editable product fields', async () => {
    const user = userEvent.setup()
    const item = await saveItem()
    const categories = await repository.getCategories()
    const dairyCategory = categories.find(
      (category) => category.name === 'Nabiał',
    )
    if (!dairyCategory) {
      throw new Error('The default "Nabiał" category was not seeded.')
    }

    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })
    await user.click(
      screen.getByRole('button', { name: strings.editItem(item.name) }),
    )

    const nameInput = screen.getByRole('searchbox', {
      name: strings.itemName,
    })
    const saveButton = screen.getByRole('button', { name: strings.saveItem })
    await user.clear(nameInput)
    await user.click(saveButton)
    expect(screen.getByText(strings.itemNameRequired)).toBeInTheDocument()

    await user.type(nameInput, 'Jogurt')
    const quantityInput = screen.getByRole('searchbox', {
      name: strings.quantity,
    })
    await user.clear(quantityInput)
    await user.type(quantityInput, '0')
    await user.click(saveButton)
    expect(screen.getByText(strings.quantityInvalid)).toBeInTheDocument()

    await user.clear(quantityInput)
    await user.type(quantityInput, '2.5')
    await user.selectOptions(screen.getByLabelText(strings.unit), 'kg')
    await user.selectOptions(
      screen.getByLabelText(strings.category),
      dairyCategory.id,
    )
    await user.click(screen.getByRole('checkbox', { name: strings.recurring }))
    await user.click(saveButton)

    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        {
          id: item.id,
          name: 'Jogurt',
          qty: 2.5,
          unit: 'kg',
          categoryId: dairyCategory.id,
          recurring: true,
        },
      ]),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes edit without saving and initializes the next product from scratch', async () => {
    const user = userEvent.setup()
    const first = await saveItem({ id: 'first-item', name: 'Mleko' })
    const second = await saveItem({ id: 'second-item', name: 'Chleb' })

    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(first.name),
    })
    await user.click(
      screen.getByRole('button', { name: strings.editItem(first.name) }),
    )

    const nameInput = screen.getByRole('searchbox', {
      name: strings.itemName,
    })
    await user.clear(nameInput)
    await user.type(nameInput, 'Niezapisane')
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

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await expect(repository.getItems()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: first.id, name: 'Mleko' }),
        expect.objectContaining({ id: second.id, name: 'Chleb' }),
      ]),
    )

    await user.click(
      screen.getByRole('button', { name: strings.editItem(second.name) }),
    )
    expect(
      screen.getByRole('searchbox', { name: strings.itemName }),
    ).toHaveValue('Chleb')
  })

  it('merges an edited name into a purchased duplicate and can undo the merge', async () => {
    const user = userEvent.setup()
    const existing = await saveItem({
      id: 'existing-item',
      name: 'Mleko',
      qty: 1,
      unit: 'l',
      checked: true,
    })
    const edited = await saveItem({
      id: 'edited-item',
      name: 'Jogurt',
      qty: 2,
      unit: 'l',
    })
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsToBuy(existing.name),
    })
    await user.click(
      screen.getByRole('button', { name: strings.editItem(edited.name) }),
    )

    const nameInput = screen.getByRole('searchbox', {
      name: strings.itemName,
    })
    await user.clear(nameInput)
    await user.type(nameInput, 'mleko')
    await user.click(screen.getByRole('button', { name: strings.saveItem }))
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

    await waitFor(async () => {
      const savedItems = await repository.getItems()
      expect(savedItems.find(({ id }) => id === existing.id)).toMatchObject({
        qty: 3,
        checked: false,
        deletedAt: null,
      })
      expect(savedItems.find(({ id }) => id === edited.id)).toMatchObject({
        deletedAt: expect.any(Number),
      })
    })
    await user.click(screen.getByRole('button', { name: strings.undo }))
    await waitFor(async () => {
      const savedItems = await repository.getItems()
      expect(savedItems.find(({ id }) => id === existing.id)).toMatchObject({
        qty: 1,
        checked: true,
        deletedAt: null,
      })
      expect(savedItems.find(({ id }) => id === edited.id)).toMatchObject({
        name: edited.name,
        qty: edited.qty,
        deletedAt: null,
      })
    })
  })

  it('saves an edited duplicate separately when the units are incompatible', async () => {
    const user = userEvent.setup()
    const existing = await saveItem({
      id: 'existing-item',
      name: 'Mleko',
      qty: 1,
      unit: 'kg',
    })
    const edited = await saveItem({
      id: 'edited-item',
      name: 'Jogurt',
      qty: 2,
      unit: 'szt',
    })
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(existing.name),
    })
    await user.click(
      screen.getByRole('button', { name: strings.editItem(edited.name) }),
    )
    const nameInput = screen.getByRole('searchbox', {
      name: strings.itemName,
    })
    await user.clear(nameInput)
    await user.type(nameInput, 'mleko')
    await user.click(screen.getByRole('button', { name: strings.saveItem }))

    expect(
      await screen.findByText(
        strings.duplicateIncompatibleUnits(edited.unit, existing.unit),
      ),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.saveSeparately }),
    )

    await waitFor(async () => {
      const savedItems = await repository.getItems()
      expect(savedItems.find(({ id }) => id === existing.id)).toMatchObject({
        name: existing.name,
        qty: existing.qty,
        unit: existing.unit,
        deletedAt: null,
      })
      expect(savedItems.find(({ id }) => id === edited.id)).toMatchObject({
        name: 'mleko',
        qty: edited.qty,
        unit: edited.unit,
        deletedAt: null,
      })
    })
  })

  it('keeps the latest three deletion toasts in order and restores them independently', async () => {
    const user = userEvent.setup()
    const firstItem = await saveItem()
    const secondItem = await saveItem({
      id: 'item-2',
      name: 'Chleb',
      qty: 3,
      unit: 'opak',
      checked: true,
      recurring: true,
      createdAt: 123,
    })
    const thirdItem = await saveItem({
      id: 'item-3',
      name: 'Jajka',
      qty: 2,
      unit: 'szt',
      recurring: true,
      createdAt: 321,
    })
    const fourthItem = await saveItem({
      id: 'item-4',
      name: 'Masło',
      qty: 1,
      unit: 'szt',
      createdAt: 456,
    })
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(firstItem.name),
    })

    for (const item of [firstItem, secondItem, thirdItem, fourthItem]) {
      await user.click(
        screen.getByRole('button', { name: strings.deleteItem(item.name) }),
      )
      await screen.findByText(strings.itemDeletedMessage(item.name))
      await waitFor(() =>
        expect(
          screen.queryByRole('checkbox', {
            name: strings.markAsBought(item.name),
          }),
        ).not.toBeInTheDocument(),
      )
    }

    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: firstItem.id, deletedAt: expect.any(Number) },
        { id: secondItem.id, deletedAt: expect.any(Number) },
        { id: thirdItem.id, deletedAt: expect.any(Number) },
        { id: fourthItem.id, deletedAt: expect.any(Number) },
      ]),
    )
    expect(
      screen.getAllByRole('heading', { name: strings.itemDeletedTitle }),
    ).toHaveLength(3)
    expect(
      screen
        .getAllByRole('heading', { name: strings.itemDeletedTitle })
        .map(
          (heading) => heading.parentElement?.nextElementSibling?.textContent,
        ),
    ).toEqual([
      strings.itemDeletedMessage(secondItem.name),
      strings.itemDeletedMessage(thirdItem.name),
      strings.itemDeletedMessage(fourthItem.name),
    ])
    expect(
      screen.queryByText(strings.itemDeletedMessage(firstItem.name)),
    ).not.toBeInTheDocument()

    const thirdItemToast = screen
      .getByText(strings.itemDeletedMessage(thirdItem.name))
      .closest<HTMLElement>('[role="status"]')
    if (!thirdItemToast) {
      throw new Error('The deleted item toast was not rendered.')
    }
    await user.click(
      within(thirdItemToast).getByRole('button', {
        name: strings.restoreItem,
      }),
    )

    await waitFor(async () =>
      expect(
        (await repository.getItems()).find(({ id }) => id === thirdItem.id),
      ).toMatchObject({
        id: thirdItem.id,
        name: thirdItem.name,
        qty: thirdItem.qty,
        unit: thirdItem.unit,
        categoryId: thirdItem.categoryId,
        checked: thirdItem.checked,
        recurring: thirdItem.recurring,
        createdAt: thirdItem.createdAt,
        deletedAt: null,
      }),
    )
    await waitFor(() => {
      expect(
        screen.queryByText(strings.itemDeletedMessage(firstItem.name)),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText(strings.itemDeletedMessage(thirdItem.name)),
      ).not.toBeInTheDocument()
      expect(
        screen.getAllByRole('heading', { name: strings.itemDeletedTitle }),
      ).toHaveLength(2)
    })
    const secondItemToast = screen
      .getByText(strings.itemDeletedMessage(secondItem.name))
      .closest<HTMLElement>('[role="status"]')
    if (!secondItemToast) {
      throw new Error('The deleted item toast was not rendered.')
    }
    await user.click(
      within(secondItemToast).getByRole('button', {
        name: strings.closeNotification,
      }),
    )
    await waitFor(() =>
      expect(
        screen.queryByText(strings.itemDeletedMessage(secondItem.name)),
      ).not.toBeInTheDocument(),
    )
    expect(
      screen.getByText(strings.itemDeletedMessage(fourthItem.name)),
    ).toBeInTheDocument()

    const savedItems = await repository.getItems()
    expect(savedItems.find(({ id }) => id === firstItem.id)?.deletedAt).toEqual(
      expect.any(Number),
    )
    expect(
      savedItems.find(({ id }) => id === secondItem.id)?.deletedAt,
    ).toEqual(expect.any(Number))
    expect(
      savedItems.find(({ id }) => id === fourthItem.id)?.deletedAt,
    ).toEqual(expect.any(Number))
  })

  it('closes the deletion toast without restoring the product', async () => {
    const user = userEvent.setup()
    const item = await saveItem()
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })

    await user.click(
      screen.getByRole('button', { name: strings.deleteItem(item.name) }),
    )
    expect(
      await screen.findByText(strings.itemDeletedMessage(item.name)),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: strings.closeNotification }),
    )

    await waitFor(() =>
      expect(
        screen.queryByText(strings.itemDeletedMessage(item.name)),
      ).not.toBeInTheDocument(),
    )
    await expect(repository.getItems()).resolves.toMatchObject([
      { id: item.id, deletedAt: expect.any(Number) },
    ])
  })

  it('keeps the toast available and reports an error when restore fails', async () => {
    const user = userEvent.setup()
    const item = await saveItem()
    vi.spyOn(repository, 'updateItem').mockRejectedValueOnce(
      new Error('Try again later.'),
    )
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })

    await user.click(
      screen.getByRole('button', { name: strings.deleteItem(item.name) }),
    )
    await user.click(
      await screen.findByRole('button', { name: strings.restoreItem }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Try again later.',
    )
    expect(
      screen.getByText(strings.itemDeletedMessage(item.name)),
    ).toBeInTheDocument()
    await expect(repository.getItems()).resolves.toMatchObject([
      { id: item.id, deletedAt: expect.any(Number) },
    ])

    await user.click(screen.getByRole('button', { name: strings.restoreItem }))
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: item.id, deletedAt: null },
      ]),
    )
    await waitFor(() =>
      expect(
        screen.queryByText(strings.itemDeletedMessage(item.name)),
      ).not.toBeInTheDocument(),
    )
  })

  it('ignores repeated restore clicks while a restore is pending', async () => {
    const user = userEvent.setup()
    const item = await saveItem()
    const originalUpdateItem = repository.updateItem.bind(repository)
    let resolveRestore!: () => void
    const restorePending = new Promise<void>((resolve) => {
      resolveRestore = resolve
    })
    const updateItem = vi
      .spyOn(repository, 'updateItem')
      .mockImplementation(async (id, changes, expectedRevision) => {
        await restorePending
        await originalUpdateItem(id, changes, expectedRevision)
      })
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })

    await user.click(
      screen.getByRole('button', { name: strings.deleteItem(item.name) }),
    )
    const restoreButton = await screen.findByRole('button', {
      name: strings.restoreItem,
    })
    fireEvent.click(restoreButton)
    fireEvent.click(restoreButton)

    expect(updateItem).toHaveBeenCalledOnce()
    resolveRestore()
    await waitFor(async () =>
      expect(await repository.getItems()).toMatchObject([
        { id: item.id, deletedAt: null },
      ]),
    )
    expect(updateItem).toHaveBeenCalledOnce()
  })

  it('renders 100, 300 and 500 products without a limit', async () => {
    for (const count of [100, 300, 500]) {
      const categories = await repository.getCategories()
      const category = categories[0]
      const existingItems = await repository.getItems()
      await repository.bulkApply({
        items: [
          ...existingItems
            .filter((item) => item.deletedAt === null)
            .map((item) => ({
              ...item,
              deletedAt: Date.now(),
            })),
          ...Array.from({ length: count }, (_, index) => ({
            ...baseItem,
            id: `load-item-${count}-${index}`,
            name: `Produkt ${String(index + 1).padStart(3, '0')}`,
            categoryId: category.id,
          })),
        ],
      })

      const rendered = render(<ItemList repository={repository} />)
      expect(
        await screen.findAllByRole('checkbox', {
          name: /Oznacz Produkt/,
        }),
      ).toHaveLength(count)
      rendered.unmount()
    }
  })

  it('expires the undo toast after about five seconds', async () => {
    const user = userEvent.setup()
    const item = await saveItem()
    render(<ItemList repository={repository} />)
    await screen.findByRole('checkbox', {
      name: strings.markAsBought(item.name),
    })

    await user.click(
      screen.getByRole('button', { name: strings.deleteItem(item.name) }),
    )
    expect(
      await screen.findByText(strings.itemDeletedMessage(item.name)),
    ).toBeInTheDocument()

    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 5200)
    })

    expect(
      screen.queryByText(strings.itemDeletedMessage(item.name)),
    ).not.toBeInTheDocument()
    await expect(repository.getItems()).resolves.toMatchObject([
      { id: item.id, deletedAt: expect.any(Number) },
    ])
  }, 8000)
})
