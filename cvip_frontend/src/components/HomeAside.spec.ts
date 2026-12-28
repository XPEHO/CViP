import { describe, expect, it, vi } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import type { Account, UserRole } from '@/api/auth/auth.api'
import type { ConsultantSummary, MasterCv, OwnedVersion } from '@/api/cv/cv.api'
import type { MissionOverview } from '@/api/missions/missions.api'
import type { ListedShare } from '@/api/shares/shares.api'
import type { HomeData, HomeSource } from '@/services/home'
import HomeAside from './HomeAside.vue'

vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

/** Mounts the column of a user holding these roles. */
function mountAs(
  roles: UserRole[],
  data: HomeData = {},
  consultantId: string | null = null,
  failed: HomeSource[] = [],
) {
  return mount(HomeAside, {
    props: { user: { roles, consultant_id: consultantId }, data, failed: new Set(failed) },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
}

const titles = (wrapper: ReturnType<typeof mountAs>) => wrapper.findAll('h2').map((h) => h.text())

const cv = (content: Record<string, unknown> = {}) =>
  ({
    updated_at: '2026-12-01T08:00:00Z',
    confirmed_at: null,
    content: {
      summary: '',
      ai_expertise: '',
      job_title: '',
      skills: [],
      languages: [],
      education: [],
      certifications: [],
      experiences: [],
      sectors: [],
      interests: '',
      ...content,
    },
  }) as unknown as MasterCv

const share = (values: Partial<ListedShare> = {}) =>
  ({
    id: 's1',
    expires_at: '2099-01-01T00:00:00Z',
    revoked_at: null,
    recipients: [{ name: 'Alex Lecteur', revoked_at: null }],
    version: { id: 'v1', name: 'AO fictif' },
    consultant: { id: 'me' },
    client: null,
    ...values,
  }) as unknown as ListedShare

const overview: MissionOverview = {
  consultants: [{ id: 'c1', name: 'Inès Modèle', job_title: null }],
  missions: [],
}

const summary = {
  id: 'c1',
  first_name: 'Inès',
  last_name: 'Modèle',
  cv_updated_at: '2026-01-01T00:00:00Z',
  cv_confirmed_at: null,
} as ConsultantSummary

describe('HomeAside', () => {
  it('montre au consultant son CV, ce qui reste à remplir et qui l’a reçu', () => {
    const wrapper = mountAs(
      ['consultant'],
      {
        cv: cv(),
        shares: [share(), share({ id: 's2', consultant: { id: 'autre' } as never })],
      },
      'me',
    )

    expect(titles(wrapper)).toEqual(['Mon CV', 'Qui l’a reçu'])
    expect(wrapper.findAll('.mine li').length).toBeGreaterThan(0)
    expect(wrapper.get('.box').text()).toContain('Alex Lecteur')
    expect(wrapper.findAll('.box li')).toHaveLength(1)
  })

  it('nomme le client d’un partage quand il y en a un', () => {
    const wrapper = mountAs(
      ['consultant'],
      { shares: [share({ client: { id: 'cl1', name: 'Banque Ouest' } })] },
      'me',
    )

    expect(wrapper.get('.box b').text()).toBe('Banque Ouest')
  })

  it('propose au commercial les versions en cours et les consultants libres', () => {
    const version = (id: string, status: string, client: { name: string } | null) =>
      ({
        id,
        name: `Version ${id}`,
        status,
        client,
        consultant: { id: 'c1', first_name: 'Inès', last_name: 'Modèle' },
      }) as unknown as OwnedVersion
    const wrapper = mountAs(['commercial'], {
      versions: [
        version('v1', 'draft', null),
        version('v2', 'ready', { name: 'Banque Ouest' }),
        version('v3', 'sent', null),
      ],
      overview,
    })

    expect(titles(wrapper)).toEqual(['Reprendre une version', 'Disponibles ou bientôt libres'])
    expect(wrapper.text()).toContain('Inès Modèle, pour Banque Ouest')
    expect(wrapper.text()).not.toContain('Version v3')
    expect(wrapper.text()).toContain('Disponible')
  })

  it('montre au manager les fins de mission et les CV les plus anciens', () => {
    const wrapper = mountAs(['manager'], { overview, consultants: [summary] })

    expect(titles(wrapper)).toEqual(['Prochaines fins de mission', 'CV les plus anciens'])
    expect(wrapper.text()).toContain('Aucune fin de mission connue.')
    expect(wrapper.text()).toContain('Inès Modèle')
  })

  it('ne répète pas les fins de mission à un manager qui est aussi commercial', () => {
    const wrapper = mountAs(['commercial', 'manager'])

    expect(titles(wrapper)).not.toContain('Prochaines fins de mission')
  })

  it('montre aux RH les comptes et les référentiels', () => {
    const account = (id: string, active: boolean) =>
      ({
        id,
        email: `${id}@example.org`,
        first_name: null,
        last_name: null,
        name: null,
        roles: ['consultant'],
        active,
        manageable: true,
      }) as unknown as Account
    const wrapper = mountAs(['hr'], {
      accounts: [account('u1', true), account('u2', false)],
      skills: [],
      certifications: [],
    })

    expect(titles(wrapper)).toEqual(['Comptes', 'Référentiels'])
    expect(wrapper.text()).toContain('Actif')
    expect(wrapper.text()).toContain('Désactivé')
    expect(wrapper.text()).toContain('Compétences')
    expect(wrapper.text()).not.toContain('Secteurs')
  })

  it('dit ce qui se charge, ce qui est vide et ce qui n’a pas pu être lu', () => {
    expect(mountAs(['commercial']).text()).toContain('Chargement…')
    expect(mountAs(['commercial'], { versions: [] }).text()).toContain('Aucune version en cours.')
    expect(mountAs(['commercial'], {}, null, ['versions']).text()).toContain(
      'Chargement impossible.',
    )
  })

  it('dit qu’il n’y a rien à remplir sur un CV complet', () => {
    const wrapper = mountAs(
      ['consultant'],
      {
        cv: cv({
          summary: 'Fait.',
          ai_expertise: 'Fait.',
          job_title: 'Testeuse',
          skills: [{ name: 'SQL', level: 3, years: 2 }],
          languages: [{ code: 'fr', level: 'C2' }],
          education: [{ degree: 'Master' }],
          certifications: [{ name: 'Fictive' }],
          experiences: [
            {
              kind: 'previous',
              start_date: '2020-01-01',
              end_date: '2025-01-01',
              description: 'Fait.',
              skills: [],
            },
          ],
          sectors: ['Banque'],
          interests: 'Lecture',
        }),
      },
      'me',
    )

    expect(wrapper.get('.mine').text()).toContain('Toutes les rubriques sont remplies.')
  })
})
