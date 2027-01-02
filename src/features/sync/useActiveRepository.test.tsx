import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listRepository } from '../../data/repositoryInstance'
import { useActiveRepository } from './useActiveRepository'
import type { AuthState } from './useAuth'
import { SharedSnapshotRepository } from '../../data/sharedSnapshotRepository'

const activeRepositoryMocks = vi.hoisted(() => ({
  getFirebaseFirestore: vi.fn(async () => ({ id: 'firestore' })),
}))

vi.mock('../../data/firebase', () => ({
  getFirebaseFirestore: activeRepositoryMocks.getFirebaseFirestore,
}))

vi.mock('firebase/firestore', () => ({}))

describe('useActiveRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('uses Dexie for a local auth state', () => {
    const auth: AuthState = { status: 'local', user: null }
    const { result } = renderHook(() => useActiveRepository(auth))

    expect(result.current).toBe(listRepository)
  })

  it.each(['authorization-pending', 'unauthorized'] as const)(
    'does not initialize Firestore for %s',
    (status) => {
      const auth: AuthState =
        status === 'authorization-pending'
          ? {
              status,
              user: {
                email: 'owner@example.test',
                uid: 'owner-uid',
                householdId: 'household-1',
              },
            }
          : { status, user: null }
      const { result } = renderHook(() => useActiveRepository(auth))

      if (status === 'unauthorized') {
        expect(result.current).toBe(listRepository)
      } else {
        expect(result.current).toBeInstanceOf(SharedSnapshotRepository)
      }
      expect(activeRepositoryMocks.getFirebaseFirestore).not.toHaveBeenCalled()
    },
  )

  it('uses Firestore only for an authenticated household', async () => {
    const auth: AuthState = {
      status: 'authenticated',
      user: {
        email: 'owner@example.test',
        uid: 'owner-uid',
        householdId: 'household-1',
      },
    }
    const { result } = renderHook(() => useActiveRepository(auth))

    await waitFor(() =>
      expect(activeRepositoryMocks.getFirebaseFirestore).toHaveBeenCalledOnce(),
    )
    await waitFor(() =>
      expect(result.current).not.toBe(listRepository),
    )
  })

  it('does not restore an old household repository after switching households', async () => {
    let resolveFirst!: (firestore: { id: string }) => void
    activeRepositoryMocks.getFirebaseFirestore
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve
          }),
      )
      .mockResolvedValueOnce({ id: 'second-firestore' })
    const householdAuth = (householdId: string): AuthState => ({
      status: 'authenticated',
      user: {
        email: `${householdId}@example.test`,
        uid: `${householdId}-uid`,
        householdId,
      },
    })
    const { result, rerender } = renderHook(
      ({ auth }: { auth: AuthState }) => useActiveRepository(auth),
      { initialProps: { auth: householdAuth('first') } },
    )

    await waitFor(() =>
      expect(activeRepositoryMocks.getFirebaseFirestore).toHaveBeenCalledOnce(),
    )
    expect(result.current).toBe(listRepository)
    rerender({ auth: householdAuth('second') })
    await waitFor(() =>
      expect(result.current).not.toBe(listRepository),
    )
    const secondRepository = result.current

    await act(async () => {
      resolveFirst({ id: 'first-firestore' })
    })

    expect(result.current).toBe(secondRepository)
  })

  it('creates a fresh shared repository when the authenticated user changes within one household', async () => {
    const householdAuth = (uid: string): AuthState => ({
      status: 'authenticated',
      user: {
        email: `${uid}@example.test`,
        uid,
        householdId: 'household-1',
      },
    })
    const { result, rerender } = renderHook(
      ({ auth }: { auth: AuthState }) => useActiveRepository(auth),
      { initialProps: { auth: householdAuth('first-user') } },
    )

    await waitFor(() => expect(result.current).not.toBe(listRepository))
    const firstRepository = result.current

    rerender({ auth: householdAuth('second-user') })

    expect(result.current).toBe(listRepository)
    await waitFor(() => expect(result.current).not.toBe(listRepository))
    expect(result.current).not.toBe(firstRepository)
    expect(activeRepositoryMocks.getFirebaseFirestore).toHaveBeenCalledTimes(2)
  })

  it('reports Firestore initialization failures instead of silently falling back', async () => {
    activeRepositoryMocks.getFirebaseFirestore.mockRejectedValueOnce({
      code: 'unavailable',
    })
    const onError = vi.fn()
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const auth: AuthState = {
      status: 'authenticated',
      user: {
        email: 'owner@example.test',
        uid: 'owner-uid',
        householdId: 'household-1',
      },
    }
    const { result } = renderHook(() =>
      useActiveRepository(auth, undefined, onError),
    )

    await waitFor(() => expect(onError).toHaveBeenCalledOnce())
    expect(result.current).toBe(listRepository)
    expect(diagnostic).toHaveBeenCalledWith(
      'Failed to initialize shared repository',
      { code: 'unavailable' },
    )
  })
})
