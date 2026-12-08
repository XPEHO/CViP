import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { SkillLevel } from '@/api/referentials/skill-levels.api'
import SkillLevelsReferentialView from './SkillLevelsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<() => Promise<unknown>>(),
  update: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/skill-levels.api', () => ({ skillLevelsAdmin: api }))

const LEVELS: SkillLevel[] = [
  { id: 'l1', label_fr: 'Notions', label_en: 'Basic knowledge', rank: 1, active: true },
  { id: 'l5', label_fr: 'Expert', label_en: null, rank: 5, active: false },
]

describe('SkillLevelsReferentialView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.list.mockResolvedValue(LEVELS)
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('liste l’échelle par rang, sans fusion ni ajout', async () => {
    const wrapper = mount(SkillLevelsReferentialView)
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('Rang 1')
    expect(rows[0]!.text()).toContain('Basic knowledge')
    expect(rows[1]!.text()).toContain('Désactivé')
    expect(wrapper.find('button[aria-label^="Fusionner"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Synonymes')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Échelle des niveaux')
  })

  it('renomme un niveau sans toucher à son rang', async () => {
    api.update.mockResolvedValue(LEVELS[0])
    const wrapper = mount(SkillLevelsReferentialView, { attachTo: document.body })
    await flushPromises()

    await wrapper.get('button[aria-label="Modifier Notions"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.get('#level-form-title').element)
    await wrapper.get('#level-label-fr').setValue('Découverte')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('l1', {
      label_fr: 'Découverte',
      label_en: 'Basic knowledge',
    })
    expect(wrapper.get('output').text()).toBe('« Découverte » est enregistré.')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('réactive un niveau', async () => {
    api.update.mockResolvedValue(LEVELS[1])
    const wrapper = mount(SkillLevelsReferentialView)
    await flushPromises()

    await wrapper.get('button[aria-label="Réactiver Expert"]').trigger('click')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('l5', { active: true })
    expect(wrapper.get('output').text()).toBe('« Expert » est réactivé.')
  })
})
