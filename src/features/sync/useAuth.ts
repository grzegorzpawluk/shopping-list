import type { Auth, User } from 'firebase/auth'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isFirebaseConfigured } from '../../data/firebaseConfig'
import { strings } from '../../lib/strings'
import { isAllowedEmail, isAllowlistConfigured } from './authConfig'

export interface AuthenticatedUser {
  email: string
}

export type AuthState =
  | { status: 'loading' | 'local'; user: null }
  | { status: 'authenticated'; user: AuthenticatedUser }

function getAuthErrorMessage(
  error: unknown,
  fallback: string = strings.authFailed,
): string {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
      ? error.code
      : undefined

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
  if (!isAllowlistConfigured()) {
    return strings.authAllowlistNotConfigured
  }
  if (!isAllowedEmail(user.email)) {
    return strings.authNotAllowed
  }

  return null
}

export function useAuth() {
  const [authState, setAuthState] = useState<AuthState>(() => ({
    status: isFirebaseConfigured() ? 'loading' : 'local',
    user: null,
  }))
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const authRef = useRef<Auth | null>(null)
  const authChangeVersion = useRef(0)

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      return
    }

    let active = true
    let unsubscribe: (() => void) | undefined

    void Promise.all([import('../../data/firebase'), import('firebase/auth')])
      .then(([{ getFirebaseServices }, firebaseAuth]) => {
        if (active) {
          const { auth } = getFirebaseServices()
          authRef.current = auth
          unsubscribe = firebaseAuth.onAuthStateChanged(auth, (user) => {
            const changeVersion = ++authChangeVersion.current

            if (!user) {
              setAuthState({ status: 'local', user: null })
              return
            }

            setAuthState({ status: 'loading', user: null })
            const accessError = getAccessError(user)
            if (accessError || user.email === null) {
              setAuthState({ status: 'local', user: null })
              setError(accessError ?? strings.authNotAllowed)
              void firebaseAuth.signOut(auth).catch(() => {
                if (active && authChangeVersion.current === changeVersion) {
                  setError(strings.authAutomaticSignOutFailed)
                }
              })
              return
            }

            setError(null)
            setAuthState({
              status: 'authenticated',
              user: { email: user.email },
            })
          })
        }
      })
      .catch((firebaseError: unknown) => {
        if (active) {
          setAuthState({ status: 'local', user: null })
          setError(getAuthErrorMessage(firebaseError))
        }
      })

    return () => {
      active = false
      authChangeVersion.current += 1
      unsubscribe?.()
      authRef.current = null
    }
  }, [])

  const signInWithGoogle = useCallback(async () => {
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
      await signInWithPopup(auth, new GoogleAuthProvider())
    } catch (signInError: unknown) {
      setError(getAuthErrorMessage(signInError))
    } finally {
      setIsBusy(false)
    }
  }, [])

  const signOut = useCallback(async (): Promise<boolean> => {
    setError(null)
    setIsBusy(true)

    try {
      const authModule = await import('firebase/auth')
      const auth =
        authRef.current ??
        (await import('../../data/firebase')).getFirebaseServices().auth
      await authModule.signOut(auth)
      setAuthState({ status: 'local', user: null })
      return true
    } catch (signOutError: unknown) {
      setError(getAuthErrorMessage(signOutError, strings.authSignOutFailed))
      return false
    } finally {
      setIsBusy(false)
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  return {
    ...authState,
    error,
    isBusy,
    clearError,
    signInWithGoogle,
    signOut,
  }
}
