// @vitest-environment node

import { readFileSync } from 'node:fs'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  disableNetwork,
  doc,
  enableNetwork,
  setDoc,
  Timestamp,
  type Firestore,
} from 'firebase/firestore'
import { ShoppingListDatabase } from '../src/data/db'
import { FirestoreRepository } from '../src/data/firestoreRepository'
import type { Category, Item } from '../src/data/types'

const PROJECT_ID = 'shopping-list-conflicts'
const HOUSEHOLD_ID = 'conflict-test-household'
const OWNER = { uid: 'conflict-owner', email: 'owner@example.test' }
const MEMBER = { uid: 'conflict-member', email: 'member@example.test' }
const rules = readFileSync(
  new URL('../firestore.rules', import.meta.url),
  'utf8',
)
const baseItem: Item = {
  id: 'item-1',
  name: 'Mleko',
  qty: 1,
  unit: 'l',
  categoryId: 'default-nabial',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  revision: 1,
}

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)(
  'Firestore conflict handling with two clients',
  () => {
    let testEnv: RulesTestEnvironment
    let ownerRepository: FirestoreRepository
    let memberRepository: FirestoreRepository
    let testDatabase: ShoppingListDatabase
    let memberFirestore: Firestore

    beforeAll(async () => {
      testEnv = await initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: { rules },
      })
    })

    beforeEach(async () => {
      testDatabase = new ShoppingListDatabase(
        `firestore-conflicts-test-${Date.now()}-${Math.random()}`,
      )
      await testEnv.clearFirestore()
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const firestore = context.firestore()
        await setDoc(doc(firestore, 'config/access'), {
          allowedEmails: [OWNER.email, MEMBER.email],
        })
        await setDoc(doc(firestore, `households/${HOUSEHOLD_ID}`), {
          name: 'Conflict test',
          ownerUid: OWNER.uid,
          createdAt: Timestamp.now(),
        })
        for (const user of [OWNER, MEMBER]) {
          await setDoc(doc(firestore, `users/${user.uid}`), {
            householdId: HOUSEHOLD_ID,
          })
          await setDoc(
            doc(firestore, `households/${HOUSEHOLD_ID}/members/${user.uid}`),
            { email: user.email, role: 'member', joinedAt: Timestamp.now() },
          )
        }
      })

      ownerRepository = new FirestoreRepository(
        testEnv
          .authenticatedContext(OWNER.uid, {
            email: OWNER.email,
            email_verified: true,
          })
          .firestore(),
        HOUSEHOLD_ID,
        'owner-account',
        testDatabase,
      )
      memberFirestore = testEnv
        .authenticatedContext(MEMBER.uid, {
          email: MEMBER.email,
          email_verified: true,
        })
        .firestore()
      memberRepository = new FirestoreRepository(
        memberFirestore,
        HOUSEHOLD_ID,
        'member-account',
        testDatabase,
      )
      await Promise.all([
        ownerRepository.initialize(),
        memberRepository.initialize(),
      ])
    })

    afterAll(async () => {
      await testEnv?.cleanup()
    })

    afterEach(async () => {
      await testDatabase.delete()
    })

    it('rejects concurrent edits after the server revision changes', async () => {
      await ownerRepository.upsertItem(baseItem)
      await ownerRepository.waitForPendingWrites()
      await vi.waitFor(async () =>
        expect(await ownerRepository.getItems()).toMatchObject([
          { id: baseItem.id, revision: 1 },
        ]),
      )
      await ownerRepository.updateItem(
        baseItem.id,
        { checked: true },
        1,
        baseItem,
      )
      await ownerRepository.waitForPendingWrites()
      await vi.waitFor(async () =>
        expect(await ownerRepository.getItems()).toMatchObject([
          { checked: true, qty: 1, revision: 2 },
        ]),
      )

      await memberRepository.updateItem(baseItem.id, { qty: 4 }, 1)
      await vi.waitFor(async () =>
        expect(await memberRepository.getPendingItemConflicts()).toMatchObject([
          {
            expectedRevision: 1,
            serverItem: { revision: 2, checked: true },
          },
        ]),
      )

      const [saved] = await ownerRepository.getItems()
      expect(saved).toMatchObject({ checked: true, qty: 1, revision: 2 })
    })

    it('merges duplicate documents atomically and keeps the selected document ID', async () => {
      const duplicate: Item = {
        ...baseItem,
        id: 'item-2',
        name: ' mleko ',
        qty: 500,
        unit: 'ml',
      }
      await Promise.all([
        ownerRepository.upsertItem(baseItem),
        memberRepository.upsertItem(duplicate),
      ])
      await Promise.all([
        ownerRepository.waitForPendingWrites(),
        memberRepository.waitForPendingWrites(),
      ])
      await vi.waitFor(async () => {
        const saved = await ownerRepository.getItems()
        expect(saved.map(({ id }) => id).sort()).toEqual(['item-1', 'item-2'])
      })

      await ownerRepository.mergeItems(baseItem.id, duplicate.id)

      const saved = await ownerRepository.getItems()
      expect(saved.find(({ id }) => id === baseItem.id)).toMatchObject({
        qty: 1.5,
        unit: 'l',
        deletedAt: null,
      })
      expect(saved.find(({ id }) => id === duplicate.id)?.deletedAt).toEqual(
        expect.any(Number),
      )
    })
    it.each([
      {
        label: 'newly created',
        categoryId: 'category-new',
        alreadyExists: false,
      },
      {
        label: 'previously unused',
        categoryId: 'category-unused',
        alreadyExists: true,
      },
    ])(
      'shares conflict resolution with a $label category between household members',
      async ({ categoryId, alreadyExists }) => {
        const category: Category = {
          id: categoryId,
          name: 'Warzywa i owoce',
          order: 10,
          updatedAt: Date.now(),
          deletedAt: null,
        }
        if (alreadyExists) {
          await testEnv.withSecurityRulesDisabled(async (context) => {
            await setDoc(
              doc(
                context.firestore(),
                `households/${HOUSEHOLD_ID}/categories/${category.id}`,
              ),
              {
                name: category.name,
                order: category.order,
                updatedAt: Timestamp.now(),
                deletedAt: null,
              },
            )
          })
        }

        const categories = await ownerRepository.getCategories()
        const originalItem = {
          ...baseItem,
          categoryId:
            categories.find(({ name }) => name === 'Nabiał')?.id ??
            baseItem.categoryId,
        }
        await ownerRepository.upsertItem(originalItem)
        await ownerRepository.waitForPendingWrites()
        await vi.waitFor(async () =>
          expect(
            (await ownerRepository.getItems()).find(
              ({ id: itemId }) => itemId === originalItem.id,
            ),
          ).toMatchObject({ revision: 1 }),
        )
        await ownerRepository.updateItem(
          originalItem.id,
          { checked: true },
          1,
          originalItem,
        )
        await ownerRepository.waitForPendingWrites()
        await vi.waitFor(async () =>
          expect(
            (await ownerRepository.getItems()).find(
              ({ id: itemId }) => itemId === originalItem.id,
            ),
          ).toMatchObject({ revision: 2, checked: true }),
        )

        await memberRepository.updateItem(
          originalItem.id,
          { qty: 4 },
          1,
          originalItem,
        )
        await vi.waitFor(async () =>
          expect(await memberRepository.getPendingItemConflicts()).toHaveLength(
            1,
          ),
        )

        let observedCategories: Category[] = []
        let observedItems: Item[] = []
        const unsubscribeCategories = ownerRepository.subscribeCategories(
          (next) => {
            observedCategories = next
          },
          (error) => {
            throw error
          },
        )
        const unsubscribeItems = ownerRepository.subscribeItems(
          (next) => {
            observedItems = next
          },
          (error) => {
            throw error
          },
        )
        try {
          await memberRepository.upsertCategory(category)
          await vi.waitFor(() =>
            expect(
              observedCategories.find(
                ({ id: observedCategoryId }) =>
                  observedCategoryId === category.id,
              ),
            ).toMatchObject({ name: category.name }),
          )

          const [pendingConflict] =
            await memberRepository.getPendingItemConflicts()
          await memberRepository.updateItem(
            originalItem.id,
            { name: 'Cebula czerwona', qty: 7, categoryId: category.id },
            pendingConflict.serverItem.revision ?? 0,
            pendingConflict.serverItem,
          )
          await memberRepository.discardPendingItemConflict(
            pendingConflict.operationId,
          )

          await vi.waitFor(() =>
            expect(
              observedItems.find(
                ({ id: itemId }) => itemId === originalItem.id,
              ),
            ).toMatchObject({
              name: 'Cebula czerwona',
              qty: 7,
              categoryId: category.id,
              revision: 3,
            }),
          )
          await expect(memberRepository.getCategories()).resolves.toEqual(
            expect.arrayContaining([
              expect.objectContaining({ id: category.id, name: category.name }),
            ]),
          )
          await expect(memberRepository.getItems()).resolves.toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: originalItem.id,
                name: 'Cebula czerwona',
                categoryId: category.id,
                revision: 3,
              }),
            ]),
          )
        } finally {
          unsubscribeCategories()
          unsubscribeItems()
        }
      },
    )

    it('replays an offline conflict resolution with a confirmed category', async () => {
      const categories = await ownerRepository.getCategories()
      const category: Category = {
        id: 'category-offline',
        name: 'Kuchnia',
        order: 10,
        updatedAt: Date.now(),
        deletedAt: null,
      }
      await ownerRepository.upsertCategory(category)
      const originalItem = {
        ...baseItem,
        categoryId:
          categories.find(({ name }) => name === 'Nabiał')?.id ??
          baseItem.categoryId,
      }
      await ownerRepository.upsertItem(originalItem)
      await ownerRepository.waitForPendingWrites()
      await vi.waitFor(async () =>
        expect(
          (await ownerRepository.getItems()).find(
            ({ id }) => id === originalItem.id,
          ),
        ).toMatchObject({ revision: 1 }),
      )
      await ownerRepository.updateItem(
        originalItem.id,
        { checked: true },
        1,
        originalItem,
      )
      await ownerRepository.waitForPendingWrites()
      await vi.waitFor(async () =>
        expect(
          (await ownerRepository.getItems()).find(
            ({ id }) => id === originalItem.id,
          ),
        ).toMatchObject({ revision: 2, checked: true }),
      )
      await memberRepository.updateItem(
        originalItem.id,
        { qty: 4 },
        1,
        originalItem,
      )
      await vi.waitFor(async () =>
        expect(await memberRepository.getPendingItemConflicts()).toHaveLength(
          1,
        ),
      )

      let memberCategories: Category[] = []
      const unsubscribeCategories = memberRepository.subscribeCategories(
        (next) => {
          memberCategories = next
        },
        (error) => {
          throw error
        },
      )
      let networkDisabled = false
      try {
        await vi.waitFor(() => {
          expect(memberCategories).toContainEqual(
            expect.objectContaining({ id: category.id }),
          )
        })
        await disableNetwork(memberFirestore)
        networkDisabled = true
        const [pendingConflict] =
          await memberRepository.getPendingItemConflicts()
        await memberRepository.updateItem(
          originalItem.id,
          { name: 'Makaron', categoryId: category.id },
          pendingConflict.serverItem.revision ?? 0,
          pendingConflict.serverItem,
        )
        await memberRepository.discardPendingItemConflict(
          pendingConflict.operationId,
        )

        await vi.waitFor(async () =>
          expect(
            await testDatabase.pendingItemOperations
              .where('[accountId+householdId+status]')
              .equals(['member-account', HOUSEHOLD_ID, 'pending'])
              .count(),
          ).toBe(1),
        )
        await expect(ownerRepository.getItems()).resolves.toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: originalItem.id,
              name: originalItem.name,
              categoryId: originalItem.categoryId,
            }),
          ]),
        )

        await enableNetwork(memberFirestore)
        networkDisabled = false
        await vi.waitFor(async () =>
          expect(
            (await ownerRepository.getItems()).find(
              ({ id }) => id === originalItem.id,
            ),
          ).toMatchObject({
            name: 'Makaron',
            categoryId: category.id,
            revision: 3,
          }),
        )
      } finally {
        if (networkDisabled) {
          await enableNetwork(memberFirestore)
        }
        unsubscribeCategories()
      }
    })
  },
)
