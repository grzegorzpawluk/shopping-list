import type { Auth, User } from 'firebase/auth'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isFirebaseConfigured } from '../../data/firebaseConfig'
import { strings } from '../../lib/strings'

export interface AuthenticatedUser {
  email: string
  uid: string
  householdId: string
}

export interface PendingAuthenticatedUser {
  email: string
  uid: string
  householdId: string | null
}

export type AuthState =
  | { status: 'loading' | 'local' | 'unauthorized'; user: null }
  | { status: 'authorization-pending'; user: PendingAuthenticatedUser }
  | { status: 'authenticated'; user: AuthenticatedUser }

type VerificationStage =
  | 'firestore-import'
  | 'firestore-initialize'
  | 'user-document'
  | 'household-id'
  | 'membership'

type VerificationResult =
  | { allowed: true; householdId: string }
  | {
      allowed: false
      kind: 'access-denied' | 'firestore-error'
      stage: VerificationStage
      code: string
    }

function getErrorCode(error: unknown): string {
  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
    ? error.code
    : 'unknown'
}

function logFirebaseDiagnostic(
  stage: string,
  code: string,
  category?: string,
): void {
  console.error('Firebase authentication/access verification failed', {
    stage,
    code,
    ...(category ? { category } : {}),
  })
}

function waitForPendingWritesOrAbort(
  pendingWrites: Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  if (!signal) {
    return pendingWrites
  }
  if (signal.aborted) {
    return Promise.reject(new Error('Sign-out cancelled.'))
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', onAbort)
    const onAbort = () => {
      cleanup()
      reject(new Error('Sign-out cancelled.'))
    }

    signal.addEventListener('abort', onAbort, { once: true })
    pendingWrites.then(
      () => {
        cleanup()
        resolve()
      },
      (error: unknown) => {
        cleanup()
        reject(error)
      },
    )
  })
}

function getAuthErrorMessage(
  error: unknown,
  fallback: string = strings.authFailed,
): string {
  const code = getErrorCode(error)

  switch (code) {
    case 'auth/network-request-failed':
      return strings.authNetworkError
    case 'auth/unauthorized-domain':
      return strings.authUnauthorizedDomain
    case 'auth/operation-not-allowed':
      return strings.authGoogleProviderUnavailable
    case 'auth/popup-blocked':
      return strings.authPopupBlocked
    case 'auth/popup-closed-by-user':
      return strings.authPopupClosed
    default:
      if (
        error instanceof Error &&
        error.message.startsWith(
          'Missing required Firebase environment variables:',
        )
      ) {
        return error.message
      }
      return fallback
  }
}

function getAccessError(user: User): string | null {
  if (!user.emailVerified) {
    return strings.authEmailNotVerified
  }

  return null
}

async function verifyHouseholdAccess(
  user: User,
  isCurrent: () => boolean,
): Promise<VerificationResult | { kind: 'stale' }> {
  let stage: VerificationStage = 'firestore-import'

  try {
    const [firebaseServices, firestore] = await Promise.all([
      import('../../data/firebase'),
      import('firebase/firestore'),
    ])
    if (!isCurrent()) {
      return { kind: 'stale' }
    }

    stage = 'firestore-initialize'
    const db = await firebaseServices.getFirebaseFirestore()
    if (!isCurrent()) {
      return { kind: 'stale' }
    }

    stage = 'user-document'
    const userSnapshot = await firestore.getDocFromServer(
      firestore.doc(db, 'users', user.uid),
    )
    if (!isCurrent()) {
      return { kind: 'stale' }
    }

    if (!userSnapshot.exists()) {
      return {
        allowed: false,
        kind: 'access-denied',
        stage,
        code: 'user-document-missing',
      }
    }

    stage = 'household-id'
    const householdId: unknown = userSnapshot.data().householdId
    if (
      typeof householdId !== 'string' ||
      householdId.length === 0 ||
      householdId.trim() !== householdId ||
      householdId.includes('/')
    ) {
      return {
        allowed: false,
        kind: 'access-denied',
        stage,
        code: 'invalid-household-id',
      }
    }

    stage = 'membership'
    const memberSnapshot = await firestore.getDocFromServer(
      firestore.doc(db, 'households', householdId, 'members', user.uid),
    )
    if (!isCurrent()) {
      return { kind: 'stale' }
    }

    if (!memberSnapshot.exists()) {
      return {
        allowed: false,
        kind: 'access-denied',
        stage,
        code: 'membership-missing',
      }
    }

    return { allowed: true, householdId }
  } catch (error: unknown) {
    if (!isCurrent()) {
      return { kind: 'stale' }
    }
    return {
      allowed: false,
      kind: 'firestore-error',
      stage,
      code: getErrorCode(error),
    }
  }
}

function isTemporaryFirestoreFailure(code: string): boolean {
  return [
    'unavailable',
    'deadline-exceeded',
    'network-request-failed',
    'cancelled',
  ].includes(code)
}

function getCachedHouseholdId(uid: string): string | null {
  try {
    const householdId = window.localStorage.getItem(
      `firebase-auth:last-household:${uid}`,
    )
    return householdId && householdId.length > 0 ? householdId : null
  } catch {
    return null
  }
}

function cacheHouseholdId(uid: string, householdId: string): void {
  try {
    window.localStorage.setItem(
      `firebase-auth:last-household:${uid}`,
      householdId,
    )
  } catch {
    // The verified auth state remains usable without persistent cache.
  }
}

async function blockCachedSnapshot(uid: string): Promise<void> {
  const householdId = getCachedHouseholdId(uid)
  if (!householdId) {
    return
  }
  try {
    const [{ database }, { SharedSnapshotStore }] = await Promise.all([
      import('../../data/db'),
      import('../../data/sharedSnapshotStore'),
    ])
    await new SharedSnapshotStore(database).block(uid, householdId)
  } catch (error: unknown) {
    logFirebaseDiagnostic(
      'auth.block-cached-snapshot',
      getErrorCode(error),
    )
  }
}

export function useAuth() {
  const [authState, setAuthState] = useState<AuthState>(() => ({
    status: isFirebaseConfigured() ? 'loading' : 'local',
    user: null,
  }))
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [isWaitingForSync, setIsWaitingForSync] = useState(false)
  const authRef = useRef<Auth | null>(null)
  const authChangeVersion = useRef(0)
  const preserveAccessDeniedOnSignOut = useRef(false)
  const retryVerificationRef = useRef<(() => void) | null>(null)
  const retryTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      return
    }

    let active = true
    let unsubscribe: (() => void) | undefined
    let handleOnline: (() => void) | undefined

    void Promise.all([import('../../data/firebase'), import('firebase/auth')])
      .then(([{ getFirebaseServices }, firebaseAuth]) => {
        if (!active) {
          return
        }

        const { auth } = getFirebaseServices()
        authRef.current = auth
        unsubscribe = firebaseAuth.onAuthStateChanged(auth, (user) => {
          const changeVersion = ++authChangeVersion.current
          const isCurrent = () =>
            active && authChangeVersion.current === changeVersion

          if (!user) {
            retryVerificationRef.current = null
            if (retryTimerRef.current !== null) {
              window.clearTimeout(retryTimerRef.current)
              retryTimerRef.current = null
            }
            if (preserveAccessDeniedOnSignOut.current) {
              preserveAccessDeniedOnSignOut.current = false
              setAuthState({ status: 'unauthorized', user: null })
            } else {
              setAuthState({ status: 'local', user: null })
              setError(null)
            }
            return
          }

          preserveAccessDeniedOnSignOut.current = false
          setError(null)
          const pendingUser = {
            email: user.email ?? '',
            uid: user.uid,
            householdId: getCachedHouseholdId(user.uid),
          }
          setAuthState({
            status: 'authorization-pending',
            user: pendingUser,
          })

          const accessError = getAccessError(user)
          if (accessError || user.email === null) {
            setAuthState({ status: 'unauthorized', user: null })
            setError(accessError ?? strings.authNotAllowed)
            preserveAccessDeniedOnSignOut.current = true
            void blockCachedSnapshot(user.uid)
            void firebaseAuth.signOut(auth).catch((signOutError: unknown) => {
              if (isCurrent()) {
                logFirebaseDiagnostic(
                  'auth.automatic-sign-out',
                  getErrorCode(signOutError),
                )
              }
            })
            return
          }

          const runVerification = () => {
            if (!isCurrent()) {
              return
            }
            void (async () => {
              const verification = await verifyHouseholdAccess(
                user,
                isCurrent,
              )
              if (
                ('kind' in verification && verification.kind === 'stale') ||
                !isCurrent()
              ) {
                return
              }

              if (retryTimerRef.current !== null) {
                window.clearTimeout(retryTimerRef.current)
                retryTimerRef.current = null
              }

              if (verification.allowed) {
                cacheHouseholdId(user.uid, verification.householdId)
                setError(null)
                setAuthState({
                  status: 'authenticated',
                  user: {
                    email: user.email!,
                    uid: user.uid,
                    householdId: verification.householdId,
                  },
                })
                return
              }

              logFirebaseDiagnostic(
                verification.stage,
                verification.code,
                verification.kind,
              )

              if (
                verification.kind === 'access-denied' ||
                verification.code === 'permission-denied'
              ) {
                setAuthState({ status: 'unauthorized', user: null })
                setError(strings.authNotAllowed)
                preserveAccessDeniedOnSignOut.current = true
                void blockCachedSnapshot(user.uid)
                void firebaseAuth.signOut(auth).catch((signOutError: unknown) => {
                  preserveAccessDeniedOnSignOut.current = false
                  if (isCurrent()) {
                    logFirebaseDiagnostic(
                      'auth.automatic-sign-out',
                      getErrorCode(signOutError),
                    )
                  }
                })
                return
              }

              setAuthState({
                status: 'authorization-pending',
                user: {
                  email: user.email!,
                  uid: user.uid,
                  householdId: getCachedHouseholdId(user.uid),
                },
              })
              setError(
                isTemporaryFirestoreFailure(verification.code)
                  ? strings.authVerificationUnavailable
                  : strings.authVerificationFailed,
              )

              if (typeof window !== 'undefined') {
                retryTimerRef.current = window.setTimeout(() => {
                  retryTimerRef.current = null
                  retryVerificationRef.current?.()
                }, 15_000)
              }
            })()
          }

          retryVerificationRef.current = runVerification
          runVerification()
        })

        handleOnline = () => {
          retryVerificationRef.current?.()
        }
        window.addEventListener('online', handleOnline)
      })
      .catch((firebaseError: unknown) => {
        if (active) {
          logFirebaseDiagnostic(
            'auth.initialize',
            getErrorCode(firebaseError),
          )
          setAuthState({ status: 'local', user: null })
          setError(getAuthErrorMessage(firebaseError))
        }
      })

    return () => {
      active = false
      authChangeVersion.current += 1
      retryVerificationRef.current = null
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current)
        retryTimerRef.current = null
      }
      if (handleOnline) {
        window.removeEventListener('online', handleOnline)
      }
      unsubscribe?.()
      authRef.current = null
    }
  }, [])

  const signInWithGoogle = useCallback(async () => {
    preserveAccessDeniedOnSignOut.current = false
    setError(null)
    setIsBusy(true)

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setError(strings.authOffline)
        return
      }

      const [{ getFirebaseServices }, { GoogleAuthProvider, signInWithPopup }] =
        await Promise.all([
          import('../../data/firebase'),
          import('firebase/auth'),
        ])
      const { auth } = getFirebaseServices()
      authRef.current = auth
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
    } catch (signInError: unknown) {
      logFirebaseDiagnostic('auth.sign-in', getErrorCode(signInError))
      setError(getAuthErrorMessage(signInError))
    } finally {
      setIsBusy(false)
    }
  }, [])

  const signOut = useCallback(
    async (
      signal?: AbortSignal,
      waitForRepositoryWrites?: () => Promise<void>,
    ): Promise<boolean> => {
      preserveAccessDeniedOnSignOut.current = false
      setError(null)
      setIsBusy(true)
      setIsWaitingForSync(true)
      const authVersionAtStart = authChangeVersion.current
      let stage = 'auth.sign-out-initialize'
      let signOutVersion: number | undefined

      try {
        const [firebaseServices, authModule, firestoreModule] =
          await Promise.all([
            import('../../data/firebase'),
            import('firebase/auth'),
            import('firebase/firestore'),
          ])
        if (
          signal?.aborted ||
          authChangeVersion.current !== authVersionAtStart
        ) {
          return false
        }

        const auth =
          authRef.current ?? firebaseServices.getFirebaseServices().auth
        if (waitForRepositoryWrites) {
          stage = 'repository.pending-writes'
          await waitForPendingWritesOrAbort(
            waitForRepositoryWrites(),
            signal,
          )
          if (
            signal?.aborted ||
            authChangeVersion.current !== authVersionAtStart
          ) {
            return false
          }
        }

        stage = 'firestore.pending-writes'
        const firestore = await firebaseServices.getFirebaseFirestore()
        if (
          signal?.aborted ||
          authChangeVersion.current !== authVersionAtStart
        ) {
          return false
        }
        await waitForPendingWritesOrAbort(
          firestoreModule.waitForPendingWrites(firestore),
          signal,
        )
        if (
          signal?.aborted ||
          authChangeVersion.current !== authVersionAtStart
        ) {
          return false
        }

        setIsWaitingForSync(false)
        stage = 'auth.sign-out'
        signOutVersion = ++authChangeVersion.current
        await authModule.signOut(auth)
        if (authChangeVersion.current === signOutVersion) {
          setAuthState({ status: 'local', user: null })
        }
        return true
      } catch (signOutError: unknown) {
        const expectedAuthVersion = signOutVersion ?? authVersionAtStart
        if (
          signal?.aborted ||
          authChangeVersion.current !== expectedAuthVersion
        ) {
          return false
        }
        logFirebaseDiagnostic(stage, getErrorCode(signOutError))
        setError(
          stage === 'firestore.pending-writes'
            ? strings.authSignOutSyncFailed
            : getAuthErrorMessage(signOutError, strings.authSignOutFailed),
        )
        return false
      } finally {
        setIsWaitingForSync(false)
        setIsBusy(false)
      }
    },
    [],
  )

  const clearError = useCallback(() => {
    preserveAccessDeniedOnSignOut.current = false
    setError(null)
  }, [])

  return {
    ...authState,
    error,
    isBusy,
    isWaitingForSync,
    clearError,
    signInWithGoogle,
    signOut,
  }
}
