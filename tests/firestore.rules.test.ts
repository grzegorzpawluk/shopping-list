// @vitest-environment node

import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, afterAll, describe, it } from 'vitest'
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc } from 'firebase/firestore'

const PROJECT_ID = 'shopping-list-ig'
const HOUSEHOLD_ID = 'householdI&G'

const USER = {
  uid: 'test-user-1',
  email: 'user1@example.com',
}

const WIFE = {
  uid: 'test-user-2',
  email: 'user2@example.com',
}

const STRANGER = {
  uid: 'test-stranger',
  email: 'stranger@example.com',
}

const OTHER_USER = {
  uid: 'test-user-other-household',
  email: 'other@example.com',
}

const OTHER_HOUSEHOLD_ID = 'other-household'

let testEnv: RulesTestEnvironment

const rules = readFileSync(
  new URL('../firestore.rules', import.meta.url),
  'utf8',
)

async function seedDatabase() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()

    await setDoc(doc(db, 'config/access'), {
      allowedEmails: [USER.email, WIFE.email, OTHER_USER.email],
    })

    await setDoc(doc(db, `households/${HOUSEHOLD_ID}`), {
      name: 'Test household',
      ownerUid: USER.uid,
      createdAt: new Date(),
    })

    for (const [member, role] of [
      [USER, 'owner'],
      [WIFE, 'member'],
    ] as const) {
      await setDoc(doc(db, `users/${member.uid}`), {
        householdId: HOUSEHOLD_ID,
      })

      await setDoc(
        doc(db, `households/${HOUSEHOLD_ID}/members/${member.uid}`),
        {
          role,
          email: member.email,
          joinedAt: new Date(),
        },
      )
    }

    await setDoc(doc(db, `households/${OTHER_HOUSEHOLD_ID}`), {
      name: 'Other household',
      ownerUid: OTHER_USER.uid,
      createdAt: new Date(),
    })

    await setDoc(doc(db, `users/${OTHER_USER.uid}`), {
      householdId: OTHER_HOUSEHOLD_ID,
    })

    await setDoc(
      doc(db, `households/${OTHER_HOUSEHOLD_ID}/members/${OTHER_USER.uid}`),
      {
        role: 'owner',
        email: OTHER_USER.email,
        joinedAt: new Date(),
      },
    )
  })
}

function authenticatedDb(
  user: typeof USER | typeof WIFE | typeof STRANGER | typeof OTHER_USER,
  emailVerified = true,
) {
  return testEnv
    .authenticatedContext(user.uid, {
      email: user.email,
      email_verified: emailVerified,
    })
    .firestore()
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
    },
  })
})

beforeEach(async () => {
  await testEnv.clearFirestore()
  await seedDatabase()
})

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup()
  }
})

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)(
  'Firestore Security Rules',
  () => {
    describe('Dostęp do gospodarstwa', () => {
      it('pozwala właścicielowi odczytać gospodarstwo', async () => {
        const db = authenticatedDb(USER)

        await assertSucceeds(getDoc(doc(db, `households/${HOUSEHOLD_ID}`)))
      })

      it('pozwala żonie odczytać gospodarstwo', async () => {
        const db = authenticatedDb(WIFE)

        await assertSucceeds(getDoc(doc(db, `households/${HOUSEHOLD_ID}`)))
      })

      it('blokuje dostęp obcej osobie', async () => {
        const db = authenticatedDb(STRANGER)

        await assertFails(getDoc(doc(db, `households/${HOUSEHOLD_ID}`)))
      })

      it('blokuje dostęp niezalogowanemu użytkownikowi', async () => {
        const db = testEnv.unauthenticatedContext().firestore()

        await assertFails(getDoc(doc(db, `households/${HOUSEHOLD_ID}`)))
      })
    })

    describe('Dokumenty użytkowników', () => {
      it('pozwala odczytać własny dokument użytkownika', async () => {
        const db = authenticatedDb(USER)

        await assertSucceeds(getDoc(doc(db, `users/${USER.uid}`)))
      })

      it('blokuje odczyt dokumentu innego użytkownika', async () => {
        const db = authenticatedDb(USER)

        await assertFails(getDoc(doc(db, `users/${WIFE.uid}`)))
      })
    })

    describe('Produkty i kategorie', () => {
      it('pozwala członkowi utworzyć produkt', async () => {
        const db = authenticatedDb(USER)

        await assertSucceeds(
          setDoc(doc(db, `households/${HOUSEHOLD_ID}/products/test-product`), {
            name: 'Chleb',
            quantity: 1,
            revision: 1,
          }),
        )
      })

      it('pozwala członkowi utworzyć kategorię', async () => {
        const db = authenticatedDb(WIFE)

        await assertSucceeds(
          setDoc(
            doc(db, `households/${HOUSEHOLD_ID}/categories/test-category`),
            {
              name: 'Pieczywo',
            },
          ),
        )
      })
    })

    describe('Członkostwo i konfiguracja', () => {
      it('blokuje modyfikację dokumentu członkostwa', async () => {
        const db = authenticatedDb(USER)

        await assertFails(
          setDoc(doc(db, `households/${HOUSEHOLD_ID}/members/${USER.uid}`), {
            role: 'member',
          }),
        )
      })

      it('blokuje bezpośredni odczyt config/access', async () => {
        const db = authenticatedDb(USER)

        await assertFails(getDoc(doc(db, 'config/access')))
      })
    })

    describe('Weryfikacja użytkownika', () => {
      it('blokuje dostęp użytkownikowi z niezweryfikowanym e-mailem', async () => {
        const db = authenticatedDb(USER, false)

        await assertFails(getDoc(doc(db, `households/${HOUSEHOLD_ID}`)))
      })

      it('blokuje dostęp użytkownikowi spoza allowlisty', async () => {
        const db = authenticatedDb(STRANGER)

        await assertFails(getDoc(doc(db, `households/${HOUSEHOLD_ID}`)))
      })
    })

    describe('Izolacja gospodarstw', () => {
      it('blokuje członkowi innego gospodarstwa dostęp do naszego gospodarstwa', async () => {
        const db = authenticatedDb(OTHER_USER)

        await assertFails(getDoc(doc(db, `households/${HOUSEHOLD_ID}`)))
      })

      it('blokuje członkowi innego gospodarstwa odczyt naszych produktów', async () => {
        const db = authenticatedDb(OTHER_USER)

        await assertFails(
          getDoc(doc(db, `households/${HOUSEHOLD_ID}/products/test-product`)),
        )
      })
    })

    describe('Ochrona produktów i kategorii', () => {
      it('blokuje obcej osobie odczyt produktów', async () => {
        const db = authenticatedDb(STRANGER)

        await assertFails(
          getDoc(doc(db, `households/${HOUSEHOLD_ID}/products/test-product`)),
        )
      })

      it('blokuje obcej osobie tworzenie produktów', async () => {
        const db = authenticatedDb(STRANGER)

        await assertFails(
          setDoc(
            doc(db, `households/${HOUSEHOLD_ID}/products/unauthorized-product`),
            {
              name: 'Nieautoryzowany produkt',
              quantity: 1,
            },
          ),
        )
      })

      it('blokuje obcej osobie tworzenie kategorii', async () => {
        const db = authenticatedDb(STRANGER)

        await assertFails(
          setDoc(
            doc(
              db,
              `households/${HOUSEHOLD_ID}/categories/unauthorized-category`,
            ),
            {
              name: 'Nieautoryzowana kategoria',
            },
          ),
        )
      })
    })

    describe('Ochrona członkostwa', () => {
      it('blokuje użytkownikowi samodzielne dopisanie się do gospodarstwa', async () => {
        const db = authenticatedDb(STRANGER)

        await assertFails(
          setDoc(
            doc(db, `households/${HOUSEHOLD_ID}/members/${STRANGER.uid}`),
            {
              role: 'member',
              email: STRANGER.email,
              joinedAt: new Date(),
            },
          ),
        )
      })

      it('blokuje użytkownikowi samodzielne przypisanie gospodarstwa w swoim dokumencie', async () => {
        const db = authenticatedDb(STRANGER)

        await assertFails(
          setDoc(doc(db, `users/${STRANGER.uid}`), {
            householdId: HOUSEHOLD_ID,
          }),
        )
      })
    })
  },
)
