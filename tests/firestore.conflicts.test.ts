// @vitest-environment node

import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, setDoc, Timestamp } from 'firebase/firestore'
import { FirestoreRepository } from '../src/data/firestoreRepository'
import type { Item } from '../src/data/types'

const PROJECT_ID = 'shopping-list-conflicts'
const HOUSEHOLD_ID = 'conflict-test-household'
const OWNER = { uid: 'conflict-owner', email: 'owner@example.test' }
const MEMBER = { uid: 'conflict-member', email: 'member@example.test' }
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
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
}

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)(
  'Firestore conflict handling with two clients',
  () => {
    let testEnv: RulesTestEnvironment
    let ownerRepository: FirestoreRepository
    let memberRepository: FirestoreRepository

    beforeAll(async () => {
      testEnv = await initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: { rules },
      })
    })

    beforeEach(async () => {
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
      )
      memberRepository = new FirestoreRepository(
        testEnv
          .authenticatedContext(MEMBER.uid, {
            email: MEMBER.email,
            email_verified: true,
          })
          .firestore(),
        HOUSEHOLD_ID,
      )
      await Promise.all([
        ownerRepository.initialize(),
        memberRepository.initialize(),
      ])
    })

    afterAll(async () => {
      await testEnv?.cleanup()
    })

    it('preserves different-field edits and applies same-field writes in commit order', async () => {
      await ownerRepository.upsertItem(baseItem)
      await Promise.all([
        ownerRepository.updateItem(baseItem.id, { checked: true }),
        memberRepository.updateItem(baseItem.id, { qty: 4 }),
      ])

      let [saved] = await ownerRepository.getItems()
      expect(saved).toMatchObject({ checked: true, qty: 4 })

      await ownerRepository.updateItem(baseItem.id, { qty: 2 })
      await memberRepository.updateItem(baseItem.id, { qty: 7 })
      ;[saved] = await ownerRepository.getItems()
      expect(saved.qty).toBe(7)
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
  },
)
