import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { strings } from '../../lib/strings'

type TestUser = {
  email: string | null
  emailVerified: boolean
  uid: string
}
type AuthStateListener = (user: TestUser | null) => void
type TestSnapshot = {
  exists: () => boolean
  data: () => { householdId?: unknown }
}

const authMocks = vi.hoisted(() => {
  let listener: AuthStateListener | undefined
  const authInstance = {}
  const setCustomParameters = vi.fn()

  return {
    getApps: vi.fn((): { name: string }[] => []),
    initializeApp: vi.fn(() => ({ name: '[DEFAULT]' })),
    getAuth: vi.fn(() => authInstance),
    getFirestore: vi.fn(() => ({})),
    waitForPendingWrites: vi.fn(async (): Promise<void> => undefined),
    doc: vi.fn((...segments: unknown[]) => ({
      path: segments.slice(1).join('/'),
    })),
    getDoc: vi.fn(
      async (
        reference: { path: string },
      ): Promise<TestSnapshot> => ({
        exists: () => true,
        data: () =>
          reference.path.startsWith('users/')
            ? { householdId: 'household-1' }
            : {},
      }),
    ),
    onAuthStateChanged: vi.fn(
      (_auth: unknown, nextListener: AuthStateListener) => {
        listener = nextListener
        return () => {
          listener = undefined
        }
      },
    ),
    signInWithPopup: vi.fn(),
    signOut: vi.fn(async () => undefined),
    setCustomParameters,
    GoogleAuthProvider: vi.fn(
      class GoogleAuthProvider {
        setCustomParameters = setCustomParameters
      },
    ),
    emitAuthState: (user: TestUser | null) => listener?.(user),
    clearAuthStateListener: () => {
      listener = undefined
    },
  }
})

vi.mock('firebase/app', () => ({
  getApps: authMocks.getApps,
  initializeApp: authMocks.initializeApp,
}))

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: authMocks.GoogleAuthProvider,
  getAuth: authMocks.getAuth,
  onAuthStateChanged: authMocks.onAuthStateChanged,
  signInWithPopup: authMocks.signInWithPopup,
  signOut: authMocks.signOut,
}))

vi.mock('firebase/firestore', () => ({
  getFirestore: authMocks.getFirestore,
  waitForPendingWrites: authMocks.waitForPendingWrites,
  doc: authMocks.doc,
  getDocFromServer: authMocks.getDoc,
}))

const firebaseEnvironmentNames = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
]

function configureFirebase(): void {
  for (const [index, name] of firebaseEnvironmentNames.entries()) {
    vi.stubEnv(name, `test-value-${index}`)
  }
}

function createUser(uid = 'owner-uid'): TestUser {
  return {
    email: `${uid}@example.test`,
    emailVerified: true,
    uid,
  }
}

function snapshot(
  exists: boolean,
  householdId?: unknown,
): TestSnapshot {
  return {
    exists: () => exists,
    data: () => ({ householdId }),
  }
}

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  authMocks.clearAuthStateListener()
  for (const name of firebaseEnvironmentNames) {
    vi.stubEnv(name, '')
  }
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useAuth', () => {
  it('keeps the app local and reports missing config when Google sign-in is requested', async () => {
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())

    expect(result.current.status).toBe('local')
    await act(async () => {
      await result.current.signInWithGoogle()
    })

    expect(result.current.error).toContain(
      'Missing required Firebase environment variables',
    )
    expect(authMocks.signInWithPopup).not.toHaveBeenCalled()
    expect(authMocks.initializeApp).not.toHaveBeenCalled()
    expect(authMocks.getAuth).not.toHaveBeenCalled()
  })

  it('initializes the central Firebase services only once', async () => {
    configureFirebase()
    const { getFirebaseFirestore, getFirebaseServices } =
      await import('../../data/firebase')

    const first = getFirebaseServices()
    const second = getFirebaseServices()
    const firstFirestore = await getFirebaseFirestore()
    const secondFirestore = await getFirebaseFirestore()

    expect(first).toBe(second)
    expect(firstFirestore).toBe(secondFirestore)
    expect(authMocks.initializeApp).toHaveBeenCalledOnce()
    expect(authMocks.getAuth).toHaveBeenCalledOnce()
    expect(authMocks.getFirestore).toHaveBeenCalledOnce()
  })

  it('accepts a verified member only after both documents are confirmed', async () => {
    configureFirebase()
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated')
      expect(result.current.user?.email).toBe('owner-uid@example.test')
      expect(result.current.user?.uid).toBe('owner-uid')
      expect(result.current.user?.householdId).toBe('household-1')
    })
    expect(authMocks.getDoc).toHaveBeenCalledTimes(2)
    expect(authMocks.signOut).not.toHaveBeenCalled()
  })

  it('reports a missing user document as a definite access denial', async () => {
    configureFirebase()
    authMocks.getDoc.mockResolvedValueOnce(snapshot(false))
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))

    await waitFor(() => {
      expect(result.current.status).toBe('unauthorized')
      expect(result.current.error).toBe(strings.authNotAllowed)
      expect(authMocks.signOut).toHaveBeenCalledOnce()
    })
    act(() => authMocks.emitAuthState(null))
    expect(result.current.error).toBe(strings.authNotAllowed)
    expect(diagnostic).toHaveBeenCalledWith(
      'Firebase authentication/access verification failed',
      expect.objectContaining({
        stage: 'user-document',
        code: 'user-document-missing',
        category: 'access-denied',
      }),
    )
  })

  it('rejects a malformed householdId before reading membership', async () => {
    configureFirebase()
    authMocks.getDoc.mockResolvedValueOnce(snapshot(true, 'invalid/id'))
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))

    await waitFor(() => {
      expect(result.current.error).toBe(strings.authNotAllowed)
      expect(authMocks.signOut).toHaveBeenCalledOnce()
    })
    expect(authMocks.getDoc).toHaveBeenCalledOnce()
    expect(diagnostic).toHaveBeenCalledWith(
      'Firebase authentication/access verification failed',
      expect.objectContaining({
        stage: 'household-id',
        code: 'invalid-household-id',
      }),
    )
  })

  it('reports a missing membership separately from a missing user document', async () => {
    configureFirebase()
    authMocks.getDoc
      .mockResolvedValueOnce(snapshot(true, 'household-1'))
      .mockResolvedValueOnce(snapshot(false))
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))

    await waitFor(() => expect(authMocks.signOut).toHaveBeenCalledOnce())
    expect(result.current.error).toBe(strings.authNotAllowed)
    expect(diagnostic).toHaveBeenCalledWith(
      'Firebase authentication/access verification failed',
      expect.objectContaining({
        stage: 'membership',
        code: 'membership-missing',
      }),
    )
  })

  it('treats a Rules permission denial as access denied and logs its code and stage', async () => {
    configureFirebase()
    authMocks.getDoc.mockRejectedValueOnce({ code: 'permission-denied' })
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))

    await waitFor(() => {
      expect(result.current.error).toBe(strings.authNotAllowed)
      expect(authMocks.signOut).toHaveBeenCalledOnce()
    })
    expect(diagnostic).toHaveBeenCalledWith(
      'Firebase authentication/access verification failed',
      expect.objectContaining({
        stage: 'user-document',
        code: 'permission-denied',
        category: 'firestore-error',
      }),
    )
  })

  it.each(['unavailable', 'deadline-exceeded'])(
    'keeps the Firebase session on Firestore %s',
    async (code) => {
      configureFirebase()
      authMocks.getDoc.mockRejectedValueOnce({ code })
      const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { useAuth } = await import('./useAuth')
      const { result } = renderHook(() => useAuth())
      await waitFor(() =>
        expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
      )

      act(() => authMocks.emitAuthState(createUser()))

      await waitFor(() =>
        expect(result.current.error).toBe(strings.authVerificationUnavailable),
      )
      expect(result.current.status).toBe('authorization-pending')
      expect(authMocks.signOut).not.toHaveBeenCalled()
      expect(diagnostic).toHaveBeenCalledWith(
        'Firebase authentication/access verification failed',
        expect.objectContaining({
          stage: 'user-document',
          code,
          category: 'firestore-error',
        }),
      )
    },
  )

  it('reverifies authorization on the browser online event without refresh', async () => {
    configureFirebase()
    authMocks.getDoc.mockRejectedValueOnce({ code: 'unavailable' })
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))

    await waitFor(() =>
      expect(result.current.status).toBe('authorization-pending'),
    )
    const readsBeforeOnline = authMocks.getDoc.mock.calls.length
    act(() => window.dispatchEvent(new Event('online')))

    await waitFor(() =>
      expect(result.current.status).toBe('authenticated'),
    )
    expect(result.current.user?.householdId).toBe('household-1')
    expect(authMocks.getDoc.mock.calls.length).toBeGreaterThan(readsBeforeOnline)
  })

  it('keeps the account local without signing out for an unexpected Firestore error', async () => {
    configureFirebase()
    authMocks.getDoc.mockRejectedValueOnce({ code: 'internal' })
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))

    await waitFor(() =>
      expect(result.current.error).toBe(strings.authVerificationFailed),
    )
    expect(result.current.status).toBe('authorization-pending')
    expect(authMocks.signOut).not.toHaveBeenCalled()
  })

  it('does not apply an older access result after the auth user changes', async () => {
    configureFirebase()
    let resolveFirstRead!: (value: TestSnapshot) => void
    authMocks.getDoc.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirstRead = resolve
        }),
    )
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser('first')))
    await waitFor(() => expect(authMocks.getDoc).toHaveBeenCalledOnce())
    act(() => authMocks.emitAuthState(createUser('second')))

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated')
      expect(result.current.user?.uid).toBe('second')
    })
    await act(async () => {
      resolveFirstRead(snapshot(true, 'household-old'))
    })

    expect(result.current.user?.uid).toBe('second')
    expect(authMocks.getDoc).toHaveBeenCalledTimes(3)
  })

  it('reverifies membership after logout and a later login', async () => {
    configureFirebase()
    authMocks.getDoc.mockImplementation(async (reference) =>
      snapshot(
        true,
        reference.path === 'users/second'
          ? 'household-second'
          : 'household-first',
      ),
    )
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    await act(async () => {
      await result.current.signInWithGoogle()
    })
    act(() => authMocks.emitAuthState(createUser('first')))
    await waitFor(() => expect(result.current.status).toBe('authenticated'))

    await act(async () => {
      expect(await result.current.signOut()).toBe(true)
    })
    act(() => authMocks.emitAuthState(null))
    expect(result.current.status).toBe('local')
    await act(async () => {
      await result.current.signInWithGoogle()
    })
    act(() => authMocks.emitAuthState(createUser('second')))

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated')
      expect(result.current.user?.uid).toBe('second')
      expect(result.current.user?.householdId).toBe('household-second')
    })
    expect(authMocks.getDoc).toHaveBeenCalledTimes(4)
    expect(authMocks.GoogleAuthProvider).toHaveBeenCalledTimes(2)
    expect(authMocks.setCustomParameters).toHaveBeenNthCalledWith(1, {
      prompt: 'select_account',
    })
    expect(authMocks.setCustomParameters).toHaveBeenNthCalledWith(2, {
      prompt: 'select_account',
    })
    expect(authMocks.doc.mock.calls).toEqual(
      expect.arrayContaining([
        [expect.anything(), 'users', 'second'],
        [
          expect.anything(),
          'households',
          'household-second',
          'members',
          'second',
        ],
      ]),
    )
  })

  it('cancels a pending access check when sign-out starts', async () => {
    configureFirebase()
    let resolveUserRead!: (value: TestSnapshot) => void
    authMocks.getDoc.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUserRead = resolve
        }),
    )
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => authMocks.emitAuthState(createUser()))
    await waitFor(() => expect(authMocks.getDoc).toHaveBeenCalledOnce())
    await act(async () => {
      expect(await result.current.signOut()).toBe(true)
    })
    await act(async () => {
      resolveUserRead(snapshot(true, 'household-1'))
    })

    expect(result.current.status).toBe('local')
    expect(authMocks.getDoc).toHaveBeenCalledOnce()
  })

  it('waits for Firestore writes to be acknowledged before signing out', async () => {
    configureFirebase()
    let resolvePendingWrites!: () => void
    authMocks.waitForPendingWrites.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolvePendingWrites = resolve
        }),
    )
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    act(() => authMocks.emitAuthState(createUser()))
    await waitFor(() => expect(result.current.status).toBe('authenticated'))

    let signOutPromise!: Promise<boolean>
    const waitForRepositoryWrites = vi.fn(async () => undefined)
    act(() => {
      signOutPromise = result.current.signOut(
        undefined,
        waitForRepositoryWrites,
      )
    })
    await waitFor(() =>
      expect(authMocks.waitForPendingWrites).toHaveBeenCalledOnce(),
    )
    expect(waitForRepositoryWrites).toHaveBeenCalledOnce()
    expect(result.current.isWaitingForSync).toBe(true)
    expect(authMocks.signOut).not.toHaveBeenCalled()

    await act(async () => {
      resolvePendingWrites()
      expect(await signOutPromise).toBe(true)
    })

    expect(authMocks.signOut).toHaveBeenCalledOnce()
    expect(result.current.status).toBe('local')
    expect(result.current.isWaitingForSync).toBe(false)
  })

  it('cancels a pending-write wait without signing out', async () => {
    configureFirebase()
    authMocks.waitForPendingWrites.mockImplementationOnce(
      () => new Promise(() => undefined),
    )
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    act(() => authMocks.emitAuthState(createUser()))
    await waitFor(() => expect(result.current.status).toBe('authenticated'))

    const controller = new AbortController()
    let signOutPromise!: Promise<boolean>
    act(() => {
      signOutPromise = result.current.signOut(controller.signal)
    })
    await waitFor(() =>
      expect(authMocks.waitForPendingWrites).toHaveBeenCalledOnce(),
    )
    act(() => controller.abort())
    await act(async () => {
      expect(await signOutPromise).toBe(false)
    })

    expect(result.current.status).toBe('authenticated')
    expect(result.current.error).toBeNull()
    expect(result.current.isBusy).toBe(false)
    expect(authMocks.signOut).not.toHaveBeenCalled()
  })

  it('does not sign out when Firestore cannot confirm pending writes', async () => {
    configureFirebase()
    authMocks.waitForPendingWrites.mockRejectedValueOnce({
      code: 'unavailable',
    })
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    act(() => authMocks.emitAuthState(createUser()))
    await waitFor(() => expect(result.current.status).toBe('authenticated'))

    await act(async () => {
      expect(await result.current.signOut()).toBe(false)
    })

    expect(result.current.status).toBe('authenticated')
    expect(result.current.error).toBe(strings.authSignOutSyncFailed)
    expect(authMocks.signOut).not.toHaveBeenCalled()
    expect(diagnostic).toHaveBeenCalledWith(
      'Firebase authentication/access verification failed',
      { stage: 'firestore.pending-writes', code: 'unavailable' },
    )
  })

  it('does not sign out a different account if the auth state changes while waiting', async () => {
    configureFirebase()
    let resolvePendingWrites!: () => void
    authMocks.waitForPendingWrites.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolvePendingWrites = resolve
        }),
    )
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    act(() => authMocks.emitAuthState(createUser('first')))
    await waitFor(() => expect(result.current.status).toBe('authenticated'))

    const controller = new AbortController()
    let signOutPromise!: Promise<boolean>
    act(() => {
      signOutPromise = result.current.signOut(controller.signal)
    })
    await waitFor(() =>
      expect(authMocks.waitForPendingWrites).toHaveBeenCalledOnce(),
    )
    act(() => authMocks.emitAuthState(createUser('second')))
    await waitFor(() => expect(result.current.user?.uid).toBe('second'))
    await act(async () => {
      resolvePendingWrites()
      expect(await signOutPromise).toBe(false)
    })

    expect(result.current.user?.uid).toBe('second')
    expect(authMocks.signOut).not.toHaveBeenCalled()
  })

  it('reports an offline sign-in failure without changing the local mode', async () => {
    configureFirebase()
    authMocks.signInWithPopup.mockRejectedValue({
      code: 'auth/network-request-failed',
    })
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    act(() => authMocks.emitAuthState(null))

    await act(async () => {
      await result.current.signInWithGoogle()
    })

    expect(result.current.status).toBe('local')
    expect(result.current.error).toBe(strings.authNetworkError)
    expect(diagnostic).toHaveBeenCalledWith(
      'Firebase authentication/access verification failed',
      { stage: 'auth.sign-in', code: 'auth/network-request-failed' },
    )
  })

  it('keeps the account visible and reports a failed sign-out', async () => {
    configureFirebase()
    authMocks.signOut.mockRejectedValue({
      code: 'auth/network-request-failed',
    })
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    act(() => authMocks.emitAuthState(createUser()))
    await waitFor(() => expect(result.current.status).toBe('authenticated'))

    let signedOut: boolean | undefined
    await act(async () => {
      signedOut = await result.current.signOut()
    })

    expect(signedOut).toBe(false)
    expect(result.current.status).toBe('authenticated')
    expect(result.current.error).toBe(strings.authNetworkError)
  })
})
