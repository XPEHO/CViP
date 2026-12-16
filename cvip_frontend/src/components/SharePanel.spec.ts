import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { IssuedLink, Share } from '@/api/cv/cv.api'
import SharePanel from './SharePanel.vue'

const LINK: IssuedLink = {
  id: 'l1',
  name: 'Alex Exemple',
  email: 'alex@example.org',
  path: '/p/jeton',
  password: 'Mot-de-passe-fictif-1',
}

const SHARE: Share = {
  id: 's1',
  expires_at: '2999-01-01T00:00:00Z',
  allow_download: false,
  revoked_at: null,
  created_at: '2027-01-01T00:00:00Z',
  recipients: [
    {
      id: 'r1',
      name: 'Alex Exemple',
      email: 'alex@example.org',
      revoked_at: null,
      views: 0,
      downloads: 0,
      last_viewed_at: null,
    },
  ],
}

/** Mounts the panel, attached to the document so that focus can be checked. */
function mountPanel(
  props: {
    shares?: Share[]
    issued?: IssuedLink[]
    canEdit?: boolean
    archived?: boolean
    consultantInactive?: boolean
  } = {},
) {
  return mount(SharePanel, {
    props: { shares: [], issued: [], canEdit: true, ...props },
    attachTo: document.body,
  })
}

describe('SharePanel', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('demande la création du partage avec les destinataires saisis, puis vide le formulaire', async () => {
    const wrapper = mountPanel()

    await wrapper.get('#r-name-0').setValue('Alex Exemple')
    await wrapper.get('#r-email-0').setValue('alex@example.org')
    await wrapper.get('#days').setValue('15')
    await wrapper.get('#download').setValue(true)
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('create')).toEqual([
      [
        {
          recipients: [{ name: 'Alex Exemple', email: 'alex@example.org' }],
          expires_in_days: 15,
          allow_download: true,
        },
      ],
    ])
    expect((wrapper.get('#r-name-0').element as HTMLInputElement).value).toBe('')
  })

  it('une version archivée n’a plus de formulaire de partage et l’explique, la liste reste visible', () => {
    const wrapper = mountPanel({
      archived: true,
      shares: [{ ...SHARE, revoked_at: '2027-02-01T00:00:00Z' }],
    })

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('.share__archived').text()).toContain('ne se partage plus')
    expect(wrapper.get('.share__sent').text()).toContain('Révoqué')
  })

  it.each([false, true])(
    'la version d’un consultant désactivé n’a plus de formulaire de partage (archivée : %s)',
    (archived) => {
      const wrapper = mountPanel({
        archived,
        consultantInactive: true,
        shares: [{ ...SHARE, revoked_at: '2027-02-01T00:00:00Z' }],
      })

      expect(wrapper.find('form').exists()).toBe(false)
      expect(wrapper.find('.share__archived').exists()).toBe(false)
      expect(wrapper.get('.share__inactive').text()).toContain('Le consultant est désactivé')
      expect(wrapper.get('.share__inactive').text()).toContain('ne se partage plus')
      expect(wrapper.get('.share__sent').text()).toContain('Révoqué')
    },
  )

  it('ajoute et retire des destinataires', async () => {
    const wrapper = mountPanel()
    expect(wrapper.find('button[aria-label="Retirer le destinataire 1"]').exists()).toBe(false)

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Ajouter'))!
      .trigger('click')
    expect(wrapper.findAll('.recipient')).toHaveLength(2)

    await wrapper.get('button[aria-label="Retirer le destinataire 2"]').trigger('click')
    expect(wrapper.findAll('.recipient')).toHaveLength(1)
  })

  it('masque le formulaire sans droit d’écriture et indique l’absence de partage', () => {
    const wrapper = mountPanel({ canEdit: false })

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('pas encore été partagée')
  })

  it('affiche les liens générés avec le mot de passe masqué, puis le révèle', async () => {
    const wrapper = mountPanel({ issued: [LINK] })

    const region = wrapper.get('[aria-label="Liens générés"]')
    expect(region.text()).toContain(`${globalThis.location.origin}/api/p/jeton`)
    expect(region.text()).not.toContain(LINK.password)

    const toggle = wrapper.get('button[aria-label="Afficher le mot de passe de Alex Exemple"]')
    await toggle.trigger('click')
    expect(region.text()).toContain(LINK.password)
    expect(toggle.attributes('aria-pressed')).toBe('true')

    await toggle.trigger('click')
    expect(region.text()).not.toContain(LINK.password)
  })

  it('met le focus sur les liens quand ils apparaissent', async () => {
    const wrapper = mountPanel()

    await wrapper.setProps({ issued: [LINK] })
    await flushPromises()

    expect(document.activeElement).toBe(wrapper.get('[aria-label="Liens générés"]').element)
  })

  it('copie le lien et le mot de passe dans le presse-papiers', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = mountPanel({ issued: [LINK] })

    await wrapper.get('button[aria-label="Copier le lien de Alex Exemple"]').trigger('click')
    await wrapper
      .get('button[aria-label="Copier le mot de passe de Alex Exemple"]')
      .trigger('click')

    expect(writeText).toHaveBeenNthCalledWith(1, `${globalThis.location.origin}/api/p/jeton`)
    expect(writeText).toHaveBeenNthCalledWith(2, LINK.password)
  })

  it('liste les partages envoyés, avec leur état, et relaie les révocations', async () => {
    const wrapper = mountPanel({ shares: [SHARE] })

    expect(wrapper.get('.share__head').text()).toContain('Actif')
    await wrapper.get('.share__head button').trigger('click')
    await wrapper.get('button[aria-label="Révoquer le lien de Alex Exemple"]').trigger('click')

    expect(wrapper.emitted('revokeShare')).toEqual([['s1']])
    expect(wrapper.emitted('revokeRecipient')).toEqual([['r1']])
  })

  it('ne propose pas de révoquer un partage déjà révoqué', () => {
    const wrapper = mountPanel({
      shares: [{ ...SHARE, revoked_at: '2027-01-02T00:00:00Z' }],
    })

    expect(wrapper.get('.share__head').text()).toContain('Révoqué')
    expect(wrapper.find('.share__head button').exists()).toBe(false)
  })
})
