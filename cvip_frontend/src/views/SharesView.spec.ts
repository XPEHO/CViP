import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/core/api-error'
import * as sharesApi from '@/api/shares/shares.api'
import type { AccessRequest, ListedShare } from '@/api/shares/shares.api'
import { RouteName } from '@/router/route-name'
import SharesView from './SharesView.vue'

vi.mock('@/api/shares/shares.api')
enableAutoUnmount(afterEach)

const DAY_MS = 24 * 60 * 60 * 1000
const END = new Date(Date.now() + 10 * DAY_MS).toISOString()

/** Open share with this id. */
const share = (id: string): ListedShare => ({
  id,
  expires_at: END,
  allow_download: false,
  revoked_at: null,
  created_at: '2027-01-05T10:00:00Z',
  recipients: [
    {
      id: `r-${id}`,
      name: 'Alice Client',
      email: 'alice@example.org',
      revoked_at: null,
      views: 1,
      downloads: 0,
      last_viewed_at: '2027-01-06T10:00:00Z',
    },
  ],
  version: { id: `v-${id}`, name: 'AO fictif', status: 'sent' },
  client: { id: 'k1', name: 'Banque fictive' },
  consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
})

/** Request made from a share that is still open, or ended. */
const request = (ended = false): AccessRequest => ({
  id: 'q1',
  name: 'Dana Demande',
  email: 'dana@example.org',
  company: 'Banque fictive',
  created_at: '2027-01-07T10:00:00Z',
  asked_from: 'Alice Client',
  shared_by: 'Charlie Commercial',
  share: { id: 's1', expires_at: END, ended },
  version: { id: 'v-s1', name: 'AO fictif', status: 'sent' },
  consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
})

/** Mounts the page. */
async function mountPage() {
  const stub = { template: '<p>page</p>' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/partages', name: RouteName.Shares, component: SharesView },
      { path: '/versions/:id', name: RouteName.Version, component: stub },
    ],
  })
  await router.push('/partages')
  await router.isReady()
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(SharesView, {
    attachTo: document.body,
    global: { plugins: [router, pinia] },
  })
  await flushPromises()
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof mountPage>>

const button = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((item) => item.text() === text)!

describe('SharesView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(sharesApi.searchShares).mockResolvedValue({ items: [share('s1')], total: 1 })
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([])
  })
  afterEach(() => vi.useRealTimers())

  it('liste les partages avec leur consultant, leur client et leurs destinataires', async () => {
    const wrapper = await mountPage()

    const card = wrapper.get('.shares .card')
    expect(card.get('h2').text()).toContain('Camille Exemple')
    expect(card.get('h2 a').attributes('href')).toBe('/versions/v-s1')
    expect(card.text()).toContain('Banque fictive')
    expect(card.text()).toContain('1\u00A0consultation')
    expect(wrapper.find('#requests-title').exists()).toBe(false)
  })

  it('cherche après une pause dans la saisie, et avec les partages terminés à la demande', async () => {
    const wrapper = await mountPage()
    vi.useFakeTimers()

    await wrapper.get('input[type=search]').setValue('ban')
    await wrapper.get('input[type=search]').setValue(' banque ')
    expect(sharesApi.searchShares).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(300)
    expect(sharesApi.searchShares).toHaveBeenCalledTimes(2)
    expect(vi.mocked(sharesApi.searchShares).mock.lastCall![0]).toMatchObject({ q: 'banque' })

    await wrapper.get('input[type=checkbox]').setValue(true)
    expect(vi.mocked(sharesApi.searchShares).mock.lastCall![0]).toMatchObject({
      q: 'banque',
      include_ended: true,
    })
  })

  it('dit quand il n’y a aucun partage, pas quand la lecture a échoué', async () => {
    vi.mocked(sharesApi.searchShares).mockResolvedValue({ items: [], total: 0 })
    expect((await mountPage()).get('.empty').text()).toBe('Aucun partage.')

    vi.mocked(sharesApi.searchShares).mockRejectedValue(
      new ApiError('FORBIDDEN', 403, 'Action non autorisée.'),
    )
    const wrapper = await mountPage()
    expect(wrapper.find('.empty').exists()).toBe(false)
    expect(wrapper.get('output').text()).toBe('Action non autorisée.')
  })

  it('charge la suite et met le focus sur le premier partage ajouté', async () => {
    vi.mocked(sharesApi.searchShares).mockResolvedValue({ items: [share('s1')], total: 2 })
    const wrapper = await mountPage()
    vi.mocked(sharesApi.searchShares).mockResolvedValue({ items: [share('s2')], total: 2 })

    await button(wrapper, 'Afficher plus de partages').trigger('click')
    await flushPromises()

    const links = wrapper.findAll('.shares h2 a')
    expect(links).toHaveLength(2)
    expect(document.activeElement).toBe(links[1]!.element)
  })

  it('donne l’accès demandé jusqu’à la date des autres et montre le lien', async () => {
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([request()])
    vi.mocked(sharesApi.acceptAccessRequest).mockResolvedValue({
      recipients: [
        { name: 'Dana Demande', email: 'dana@example.org', path: '/p/abc', password: 'fictif' },
      ],
    } as never)
    const wrapper = await mountPage()
    const card = wrapper.get('.request')
    expect(card.text()).toContain('Dana Demande demande un accès')
    expect(card.text()).toContain('partagé par Charlie Commercial')

    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([])
    await card.get('.btn--primary').trigger('click')
    expect(wrapper.get('dialog[open]').text()).toContain(', comme les autres')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(sharesApi.acceptAccessRequest).toHaveBeenCalledWith('q1', null)
    expect(wrapper.get('dialog[open]').text()).toContain('Dana Demande')
    expect(wrapper.find('.request').exists()).toBe(false)
  })

  it('ne propose que des jours quand le partage d’origine est terminé', async () => {
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([request(true)])
    vi.mocked(sharesApi.acceptAccessRequest).mockRejectedValue(
      new ApiError('ACCESS_REQUEST_NOT_FOUND', 404, 'Demande introuvable.'),
    )
    const wrapper = await mountPage()

    await wrapper.get('.request .btn--primary').trigger('click')
    const options = wrapper.findAll('dialog[open] option').map((option) => option.text())
    expect(options).toEqual(['7 jours', '30 jours'])
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(sharesApi.acceptAccessRequest).toHaveBeenCalledWith('q1', 30)
    expect(wrapper.get('dialog[open] [role=alert]').text()).toBe('Demande introuvable.')

    // Un collègue y a répondu : la demande quitte la liste à la fermeture de la fenêtre.
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([])
    await wrapper.get('dialog[open] [aria-label=Fermer]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.request').exists()).toBe(false)
  })

  it('relit les partages après le refus d’une action, un collègue ayant pu les changer', async () => {
    vi.mocked(sharesApi.revokeShare).mockRejectedValue(
      new ApiError('SHARE_NOT_FOUND', 404, 'Partage introuvable.'),
    )
    const wrapper = await mountPage()

    await button(wrapper, 'Retirer tous les accès').trigger('click')
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()
    expect(wrapper.get('dialog[open]').text()).toContain('Partage introuvable.')
    vi.mocked(sharesApi.searchShares).mockResolvedValue({ items: [], total: 0 })
    await wrapper.get('dialog[open] [aria-label=Fermer]').trigger('click')
    await flushPromises()

    expect(wrapper.get('.empty').text()).toBe('Aucun partage.')
  })

  it('garde les pages affichées et relit les demandes après une action sur un partage', async () => {
    const all = [share('s1'), share('s2'), share('s3')]
    vi.mocked(sharesApi.searchShares).mockImplementation(({ offset = 0 } = {}) =>
      Promise.resolve({ items: all.slice(offset, offset + 1), total: 3 }),
    )
    const wrapper = await mountPage()
    await button(wrapper, 'Afficher plus de partages').trigger('click')
    await flushPromises()
    vi.mocked(sharesApi.listAccessRequests).mockClear()

    await wrapper
      .findAll('.shares .card')[1]!
      .get('button[aria-label^="Retirer l’accès"]')
      .trigger('click')
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()

    expect(sharesApi.revokeRecipient).toHaveBeenCalledWith('r-s2')
    expect(wrapper.findAll('.shares .card')).toHaveLength(2)
    expect(sharesApi.listAccessRequests).toHaveBeenCalledTimes(1)
  })

  it('refuse une demande après confirmation', async () => {
    vi.mocked(sharesApi.listAccessRequests).mockResolvedValue([request()])
    const wrapper = await mountPage()

    await button(wrapper, 'Refuser').trigger('click')
    expect(wrapper.get('dialog[open]').text()).toContain('n’aura pas accès au CV')
    expect(sharesApi.refuseAccessRequest).not.toHaveBeenCalled()
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()

    expect(sharesApi.refuseAccessRequest).toHaveBeenCalledWith('q1')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
  })
})
