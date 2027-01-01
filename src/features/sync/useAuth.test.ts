import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { strings } from '../../lib/strings'

type TestUser = {
  email: string | null
  emailVerified: boolean
  uid: string
}
type AuthStateListener = (user: TestUser | null) => void

const authMocks = vi.hoisted(() => {
  let listener: AuthStateListener | undefined
  const authInstance = {}

  return {
    getApps: vi.fn((): { name: string }[] => []),
    initializeApp: vi.fn(() => ({ name: '[DEFAULT]' })),
    getAuth: vi.fn(() => authInstance),
    getFirestore: vi.fn(() => ({})),
    doc: vi.fn((...segments: unknown[]) => ({
      path: segments.slice(1).join('/'),
    })),
    getDoc: vi.fn(async (reference: { path: string }) => ({
      exists: () => true,
      data: () =>
        reference.path.endsWith('/members/owner-uid')
          ? {}
          : { householdId: 'household-1' },
    })),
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
    GoogleAuthProvider: vi.fn(function GoogleAuthProvider() {}),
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
  doc: authMocks.doc,
  getDoc: authMocks.getDoc,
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
  vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_1', 'owner@example.test')
  vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_2', 'partner@example.test')
}

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  authMocks.clearAuthStateListener()
  for (const name of [
    ...firebaseEnvironmentNames,
    'VITE_FIREBASE_ALLOWED_EMAIL_1',
    'VITE_FIREBASE_ALLOWED_EMAIL_2',
  ]) {
    vi.stubEnv(name, '')
  }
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

  it('accepts a verified allowlisted user from the Firebase auth state', async () => {
    configureFirebase()
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => {
      authMocks.emitAuthState({
        email: 'owner@example.test',
        emailVerified: true,
        uid: 'owner-uid',
      })
    })

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated')
      expect(result.current.user?.email).toBe('owner@example.test')
      expect(result.current.user?.uid).toBe('owner-uid')
      expect(result.current.user?.householdId).toBe('household-1')
    })
  })

  it.skip('does not accept an account until both allowlist entries are configured', async () => {
    configureFirebase()
    vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_1', '')
    vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_2', '')
    vi.resetModules()
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => {
      authMocks.emitAuthState({
        email: 'owner@example.test',
        emailVerified: true,
        uid: 'owner-uid',
      })
    })

    await waitFor(() => {
      expect(result.current.status).toBe('local')
      expect(result.current.error).toBe(strings.authAllowlistNotConfigured)
      expect(authMocks.signOut).toHaveBeenCalledOnce()
    })
  })

  it('signs out an unverified account and keeps it in local mode', async () => {
    configureFirebase()
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => {
      authMocks.emitAuthState({
        email: 'owner@example.test',
        emailVerified: false,
        uid: 'owner-uid',
      })
    })

    await waitFor(() => {
      expect(result.current.status).toBe('local')
      expect(result.current.error).toBe(strings.authEmailNotVerified)
      expect(authMocks.signOut).toHaveBeenCalledOnce()
    })
  })

  it.skip('signs out an account outside the allowlist', async () => {
    configureFirebase()
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )

    act(() => {
      authMocks.emitAuthState({
        email: 'other@example.test',
        emailVerified: true,
        uid: 'other-uid',
      })
    })

    await waitFor(() => {
      expect(result.current.status).toBe('local')
      expect(result.current.error).toBe(strings.authNotAllowed)
      expect(authMocks.signOut).toHaveBeenCalledOnce()
    })
  })

  it('reports an offline sign-in failure without changing the local mode', async () => {
    configureFirebase()
    authMocks.signInWithPopup.mockRejectedValue({
      code: 'auth/network-request-failed',
    })
    const { useAuth } = await import('./useAuth')
    const { result } = renderHook(() => useAuth())
    await waitFor(() =>
      expect(authMocks.onAuthStateChanged).toHaveBeenCalledOnce(),
    )
    act(() => {
      authMocks.emitAuthState(null)
    })

    await act(async () => {
      await result.current.signInWithGoogle()
    })

    expect(result.current.status).toBe('local')
    expect(result.current.error).toBe(strings.authNetworkError)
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
    act(() => {
      authMocks.emitAuthState({
        email: 'owner@example.test',
        emailVerified: true,
        uid: 'owner-uid',
      })
    })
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
