import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { Sector } from '@/api/referentials/sectors.api'
import SectorsReferentialView from './SectorsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<() => Promise<unknown>>(),
  update: vi.fn<() => Promise<unknown>>(),
  merge: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/sectors.api', () => ({ sectorsAdmin: api }))

/** Fictitious sector, active and canonical by default. */
function sector(values: Partial<Sector> = {}): Sector {
  return {
    id: 'x1',
    name_fr: 'Énergie',
    name_en: 'Energy',
    active: true,
    merged_into_id: null,
    ...values,
  }
}

const SECTORS = [
  sector(),
  sector({ id: 'x2', name_fr: 'Energie', merged_into_id: 'x1', active: false }),
  sector({ id: 'x3', name_fr: 'Banque', name_en: null }),
]

describe('SectorsReferentialView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.list.mockResolvedValue(SECTORS)
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('liste les secteurs avec nom anglais, synonymes et statut accordé au masculin', async () => {
    const wrapper = mount(SectorsReferentialView)
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('Energy')
    expect(rows[0]!.text()).toContain('Energie')
    expect(rows[0]!.text()).toContain('Actif')
    expect(rows[1]!.text()).toContain('Aucun')
  })

  it('modifie le nom anglais d’un secteur', async () => {
    api.update.mockResolvedValue(sector())
    const wrapper = mount(SectorsReferentialView, { attachTo: document.body })
    await flushPromises()

    await wrapper.get('button[aria-label="Modifier Banque"]').trigger('click')
    await flushPromises()
    await wrapper.get('#sector-name-en').setValue('Banking')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('x3', { name_fr: 'Banque', name_en: 'Banking' })
    expect(wrapper.get('output').text()).toBe('« Banque » est enregistré.')
  })

  it('désactive un secteur', async () => {
    api.update.mockResolvedValue(sector())
    const wrapper = mount(SectorsReferentialView)
    await flushPromises()

    await wrapper.get('button[aria-label="Désactiver Banque"]').trigger('click')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('x3', { active: false })
    expect(wrapper.get('output').text()).toBe(
      '« Banque » est désactivé : il n’est plus proposé à la saisie des CV.',
    )
  })
})
