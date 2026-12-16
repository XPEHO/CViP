import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import type { ConsultantSummary } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { RouteName } from '@/router/route-name'
import ConsultantsView from './ConsultantsView.vue'

vi.mock('@/api/cv/cv.api')

const TWO_YEARS_AGO = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000).toISOString()

const CONSULTANTS: ConsultantSummary[] = [
  {
    id: 'c1',
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: 'Développeuse',
    cv_updated_at: new Date().toISOString(),
    cv_confirmed_at: null,
    skills: ['Vue.js', 'TypeScript', 'PostgreSQL'],
  },
  {
    id: 'c2',
    first_name: 'Sam',
    last_name: 'Fictif',
    job_title: null,
    cv_updated_at: TWO_YEARS_AGO,
    cv_confirmed_at: null,
    skills: [],
  },
]

/** Mounts the list on a router that knows the target pages. */
async function mountPage() {
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/consultants', name: RouteName.Consultants, component: ConsultantsView },
      { path: '/consultants/:id', name: RouteName.ConsultantVersions, component: stub },
    ],
  })
  await router.push('/consultants')
  await router.isReady()
  const wrapper = mount(ConsultantsView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('ConsultantsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.listConsultants).mockResolvedValue(CONSULTANTS)
  })

  it('liste les consultants avec leurs initiales, leur intitulé et la fraîcheur du CV', async () => {
    const wrapper = await mountPage()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.get('.avatar').text()).toBe('CE')
    expect(rows[0]!.text()).toContain('Développeuse')
    expect(rows[0]!.text()).toContain('Aujourd’hui')
    expect(rows[1]!.text()).toContain('—')
    expect(rows[1]!.get('.badge').classes()).toContain('badge--warning')
    expect(wrapper.text()).toContain('2 consultants')
  })

  it('liste toutes les compétences du CV, dans l’ordre du CV', async () => {
    const wrapper = await mountPage()

    const [first, second] = wrapper.findAll('tbody tr')
    expect(first!.findAll('.skills li').map((li) => li.text())).toEqual([
      'Vue.js',
      'TypeScript',
      'PostgreSQL',
    ])
    expect(second!.find('.skills').exists()).toBe(false)
    expect(second!.findAll('td')[2]!.text()).toBe('—')
    expect(wrapper.findAll('th').map((th) => th.text())).toContain('Compétences')
  })

  it('renvoie vers les versions d’un consultant', async () => {
    const wrapper = await mountPage()

    const link = wrapper.get('a[aria-label="Versions de Camille Exemple"]')

    expect(link.attributes('href')).toBe('/consultants/c1')
  })

  it('cherche par nom ou compétence en retirant les espaces autour', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#q').setValue('  vue ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.listConsultants).toHaveBeenLastCalledWith('vue')
  })

  it('n’affiche que les CV non à jour à la demande', async () => {
    const wrapper = await mountPage()
    const toggle = wrapper.get('button[aria-pressed]')
    expect(toggle.text()).toContain('(1)')

    await toggle.trigger('click')

    expect(toggle.attributes('aria-pressed')).toBe('true')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('Sam Fictif')
  })

  it('ne signale plus un CV ancien que son consultant a confirmé à jour', async () => {
    vi.mocked(cvApi.listConsultants).mockResolvedValue([
      { ...CONSULTANTS[1]!, cv_confirmed_at: new Date().toISOString() },
    ])

    const wrapper = await mountPage()

    const badge = wrapper.get('tbody .badge')
    expect(badge.classes()).toContain('badge--success')
    expect(badge.text()).toBe('Aujourd’hui')
    expect(badge.attributes('title')).toContain('Confirmé à jour le')
    expect(wrapper.get('button[aria-pressed]').text()).toContain('(0)')
  })

  it('indique qu’aucun consultant ne correspond', async () => {
    vi.mocked(cvApi.listConsultants).mockResolvedValue([])

    const wrapper = await mountPage()

    expect(wrapper.get('tbody').text()).toBe('Aucun consultant trouvé.')
  })

  it('affiche l’erreur du serveur', async () => {
    vi.mocked(cvApi.listConsultants).mockRejectedValue(
      new ApiError('FORBIDDEN', 403, 'Action non autorisée pour votre rôle.'),
    )

    const wrapper = await mountPage()

    expect(wrapper.get('output').text()).toBe('Action non autorisée pour votre rôle.')
  })
})
