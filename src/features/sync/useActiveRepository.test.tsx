import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listRepository } from '../../data/repositoryInstance'
import { useActiveRepository } from './useActiveRepository'
import type { AuthState } from './useAuth'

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
})
