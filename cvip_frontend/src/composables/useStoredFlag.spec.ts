import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useStoredFlag } from './useStoredFlag'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('useStoredFlag', () => {
  it('retient le choix d’une visite à l’autre', async () => {
    const flag = useStoredFlag('essai')
    expect(flag.value).toBe(false)
    flag.value = true
    await nextTick()
    expect(useStoredFlag('essai').value).toBe(true)
  })

  it('reste utilisable quand le navigateur refuse le stockage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refusé')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refusé')
    })
    const flag = useStoredFlag('essai', true)
    expect(flag.value).toBe(true)
    flag.value = false
    await nextTick()
    expect(flag.value).toBe(false)
  })
})
