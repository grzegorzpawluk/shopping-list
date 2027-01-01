import { describe, expect, it } from 'vitest'
import { normalizeName } from './normalize'

describe('normalizeName', () => {
  it('trims and collapses whitespace, lowercases, and removes Polish diacritics', () => {
    expect(normalizeName('  Zażółć   JAJKA  ')).toBe('zazolc jajka')
  })

  it('returns an empty string for whitespace-only names', () => {
    expect(normalizeName(' \t\n ')).toBe('')
  })

  it('normalizes Unicode, emoji, decorations, and punctuation for duplicate matching', () => {
    expect(normalizeName('  Pomarańcze 🍊  ')).toBe('pomarancze')
    expect(normalizeName('Masło - jeśli na promocji')).toBe(
      'maslo jesli na promocji',
    )
  })
})
