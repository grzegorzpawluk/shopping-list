import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_1', '')
  vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_2', '')
  vi.resetModules()
})

describe('Firebase auth allowlist', () => {
  it('does not authorize users when the allowlist is empty', async () => {
    const { isAllowedEmail, isAllowlistConfigured } =
      await import('./authConfig')

    expect(isAllowlistConfigured()).toBe(false)
    expect(isAllowedEmail('owner@example.test')).toBe(false)
  })

  it('matches complete allowlisted addresses and not just their domain', async () => {
    vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_1', 'owner@example.test')
    vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_2', 'partner@example.test')
    vi.resetModules()

    const { isAllowedEmail, isAllowlistConfigured } =
      await import('./authConfig')

    expect(isAllowlistConfigured()).toBe(true)
    expect(isAllowedEmail('OWNER@example.test')).toBe(true)
    expect(isAllowedEmail('someone@example.test')).toBe(false)
    expect(isAllowedEmail(null)).toBe(false)
  })

  it('does not consider blank or duplicate entries a configured allowlist', async () => {
    vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_1', 'owner@example.test')
    vi.stubEnv('VITE_FIREBASE_ALLOWED_EMAIL_2', 'OWNER@example.test')
    vi.resetModules()

    const { isAllowedEmail, isAllowlistConfigured } =
      await import('./authConfig')

    expect(isAllowlistConfigured()).toBe(false)
    expect(isAllowedEmail('owner@example.test')).toBe(false)
  })
})
