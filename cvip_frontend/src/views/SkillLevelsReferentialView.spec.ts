import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import SkillLevelsReferentialView from './SkillLevelsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<(values: unknown) => Promise<unknown>>(),
  update: vi.fn<(id: string, values: unknown) => Promise<unknown>>(),
  merge: vi.fn<(id: string, target: string) => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/skill-levels.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/referentials/skill-levels.api')>()),
  skillLevelsAdmin: api,
}))
enableAutoUnmount(afterEach)

const ITEMS = [
  { id: 'l1', label_fr: 'Notions', label_en: 'Beginner', rank: 1, active: true },
  { id: 'l2', label_fr: 'Pratique', label_en: null, rank: 2, active: false },
]

/** Mounts the tab in the page, so that its windows and menus work. */
async function mountPage() {
  const wrapper = mount(SkillLevelsReferentialView, {
    attachTo: document.body,
    global: { stubs: { RouterLink: true } },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.resetAllMocks()
  api.list.mockResolvedValue(ITEMS)
})

describe('SkillLevelsReferentialView', () => {
  it('montre l’échelle dans l’ordre des rangs, sans poignée ni ajout', async () => {
    const wrapper = await mountPage()

    const entries = wrapper.findAll('li.entry')
    expect(entries[0]!.text()).toContain('1 sur 2')
    expect(entries[1]!.text()).toContain('Désactivé')
    expect(wrapper.find('[data-sort-grip]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Nouveau niveau')
  })

  it('renomme un niveau sans toucher à son nom anglais', async () => {
    const wrapper = await mountPage()

    await wrapper.get('li.entry button.name').trigger('click')
    await wrapper.get('#level-label-fr').setValue('Découverte')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('l1', { label_fr: 'Découverte' })
  })
})
