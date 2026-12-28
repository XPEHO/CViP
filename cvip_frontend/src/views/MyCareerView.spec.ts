import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import * as clientsApi from '@/api/clients/clients.api'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent, CvExperience, CvMission, MasterCv } from '@/api/cv/cv.api'
import MonthField from '@/components/MonthField.vue'
import SortableList from '@/components/SortableList.vue'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import MyCareerView from './MyCareerView.vue'

vi.mock('@/api/cv/cv.api', async (original) => ({
  ...(await original<typeof cvApi>()),
  getMasterCv: vi.fn<typeof cvApi.getMasterCv>(),
  saveMasterCv: vi.fn<typeof cvApi.saveMasterCv>(),
}))
vi.mock('@/api/clients/clients.api')
vi.mock('@/api/referentials/skills.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const MISSION: CvExperience = {
  kind: 'mission',
  company: 'Client fictif',
  title: 'Développeuse',
  start_date: '2023-03-01',
  end_date: null,
  description: 'Refonte.',
  skills: [],
}
/** Mission behind an experience, entered by a commercial unless told otherwise. */
const mission = (values: Partial<CvMission> = {}): CvMission => ({
  id: 'm1',
  linked: true,
  client_id: 'cl1',
  client_name: 'Banque Ouest',
  project_name: 'Portail',
  team_context: null,
  owner_name: 'Victor Exemple',
  kept_apart_from: [],
  twin_id: null,
  ...values,
})
const PREVIOUS: CvExperience = {
  kind: 'previous',
  company: 'Société avant',
  title: 'Apprentie',
  start_date: '2019-09-01',
  end_date: '2021-08-01',
  description: '',
  skills: [],
}

const CONTENT: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: '',
  ai_expertise: '',
  skills: [],
  languages: [],
  education: [],
  certifications: [],
  experiences: [MISSION, PREVIOUS],
  sectors: [],
  interests: '',
}

/** Master CV as the server sends it. */
const stored = (content: CvContent = CONTENT): MasterCv => ({
  content: structuredClone(content),
  updated_at: '2027-01-05T10:00:00.000Z',
  confirmed_at: null,
})

/** Mounts the page at this address. */
async function mountPage(address = '/mon-cv/parcours') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'camille@example.org',
    name: null,
    roles: ['consultant'],
    consultant_id: 'c1',
    must_change_password: false,
    capabilities: [],
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/mon-cv/parcours', component: MyCareerView }],
  })
  await router.push(address)
  await router.isReady()
  const wrapper = mount(defineComponent({ render: () => h(RouterView) }), {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>

/** Button showing exactly this text. */
const button = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((b) => b.text() === text)

/** Button that opens the experience of this employer. */
const header = (wrapper: Wrapper, company: string) =>
  wrapper.findAll('.career__toggle').find((b) => b.text().includes(company))!

/** Field of the open experience named by this label. */
const field = (wrapper: Wrapper, label: string) => {
  const id = wrapper
    .findAll('label')
    .find((l) => l.text() === label)!
    .attributes('for')
  return wrapper.get(`[id="${id}"]`)
}

/** Experiences sent by the last save. */
const saved = () => vi.mocked(cvApi.saveMasterCv).mock.lastCall![1].experiences

/** Submits the page, as « Enregistrer » does. */
async function submit(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

enableAutoUnmount(afterEach)

describe('MyCareerView', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(stored())
    vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) =>
      stored(JSON.parse(JSON.stringify(content)) as CvContent),
    )
  })

  it('range les missions XPEHO et les expériences antérieures en deux blocs', async () => {
    const wrapper = await mountPage()

    expect(wrapper.findAll('.block h2').map((title) => title.text())).toEqual([
      'Missions XPEHO 1',
      'Expériences antérieures 1',
    ])
    expect(header(wrapper, 'Client fictif').text()).toContain('03/2023 – En cours')
    expect(header(wrapper, 'Société avant').element.parentElement!.textContent).toContain(
      'À compléter',
    )
  })

  it('enregistre ce qui est saisi dans l’expérience ouverte, mention « Stage » comprise', async () => {
    const wrapper = await mountPage()

    await header(wrapper, 'Société avant').trigger('click')
    await field(wrapper, 'Poste').setValue('Stagiaire')
    await field(wrapper, 'Alternance ou stage (facultatif)').setValue('internship')
    await submit(wrapper)

    expect(saved()[1]).toMatchObject({ title: 'Stagiaire', contract: 'internship' })
  })

  it('n’enregistre une nouvelle expérience antérieure qu’avec sa date de fin', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Ajouter une expérience')!.trigger('click')
    await flushPromises()
    await field(wrapper, 'Poste').setValue('Testeuse')
    await field(wrapper, 'Entreprise').setValue('Autre société')
    await wrapper.get('[aria-label="Début, mois"]').setValue('01')
    await wrapper.get('[aria-label="Début, année"]').setValue('2018')
    await submit(wrapper)
    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()

    await wrapper.get('[aria-label="Fin, mois"]').setValue('06')
    await wrapper.get('[aria-label="Fin, année"]').setValue('2019')
    await submit(wrapper)

    expect(saved()[1]).toMatchObject({
      company: 'Autre société',
      start_date: '2018-01-01',
      end_date: '2019-06-01',
    })
  })

  it('ne demande la fin d’une mission que si elle est terminée', async () => {
    const wrapper = await mountPage()
    await header(wrapper, 'Client fictif').trigger('click')
    expect(wrapper.find('[aria-label="Fin, mois"]').exists()).toBe(false)

    await wrapper.get('input[type="checkbox"]').setValue(false)

    expect(wrapper.get('[aria-label="Fin, mois"]').attributes('required')).toBeDefined()
  })

  it('recoche « J’y travaille toujours » quand Ctrl+Z retire la date de fin saisie', async () => {
    const wrapper = await mountPage()
    await header(wrapper, 'Client fictif').trigger('click')
    const running = () => wrapper.get<HTMLInputElement>('input[type="checkbox"]')
    await running().setValue(false)
    const end = wrapper.findAllComponents(MonthField).find((f) => f.props('label') === 'Fin')!
    end.vm.$emit('update:modelValue', '2025-06-01')
    await flushPromises()

    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }),
    )
    await flushPromises()

    expect(running().element.checked).toBe(true)
  })

  it('supprime une expérience après confirmation, tout de suite, avec de quoi annuler', async () => {
    const wrapper = await mountPage()
    await header(wrapper, 'Société avant').trigger('click')

    await button(wrapper, 'Supprimer cette expérience')!.trigger('click')
    expect(wrapper.text()).toContain('Les versions déjà créées ne changent pas.')
    await button(wrapper, 'Supprimer l’expérience')!.trigger('click')
    await flushPromises()

    expect(saved()).toEqual([MISSION])
    expect(useToast().current.value?.text).toBe('Société avant supprimée')
    await useToast().current.value?.undo?.()
    await flushPromises()
    expect(saved()).toEqual([MISSION, PREVIOUS])
  })

  it('avec une saisie en cours, un changement d’ordre attend « Enregistrer »', async () => {
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(
      stored({
        ...CONTENT,
        experiences: [{ ...MISSION, company: 'Ancien client', start_date: '2020-01-01' }, MISSION],
      }),
    )
    const wrapper = await mountPage()
    await header(wrapper, 'Ancien client').trigger('click')
    await field(wrapper, 'Poste').setValue('Autre poste')

    await button(wrapper, 'Remettre par date')!.trigger('click')
    await flushPromises()

    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
    expect(useToast().current.value?.text).toBe('Parcours remis par date, pensez à enregistrer')
    await submit(wrapper)
    expect(saved().map((e) => e.company)).toEqual(['Client fictif', 'Ancien client'])
  })

  it('enregistre tout de suite un ordre changé quand rien d’autre n’est en attente', async () => {
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(
      stored({ ...CONTENT, experiences: [MISSION, { ...MISSION, company: 'Autre client' }] }),
    )
    const wrapper = await mountPage()

    wrapper.findAllComponents(SortableList)[0]!.vm.$emit('move', 1, 0)
    await flushPromises()

    expect(saved().map((e) => e.company)).toEqual(['Autre client', 'Client fictif'])
    expect(useToast().current.value?.text).toBe('Ordre enregistré')
  })

  it('ouvre l’expérience demandée par l’adresse', async () => {
    const wrapper = await mountPage('/mon-cv/parcours?experience=1')

    expect((field(wrapper, 'Entreprise').element as HTMLInputElement).value).toBe('Société avant')
  })

  describe('missions', () => {
    const LINKED: CvExperience = {
      ...MISSION,
      company: 'Banque régionale',
      description: '',
      mission: mission(),
    }
    const OWN: CvExperience = {
      ...MISSION,
      company: 'Banque régionale',
      title: 'Ajoutée',
      mission: mission({ id: 'e1', linked: false, owner_name: null, twin_id: 'm1' }),
    }
    /** Opens the page on these experiences. */
    const mountWith = (experiences: CvExperience[], cv: Partial<MasterCv> = {}) => {
      vi.mocked(cvApi.getMasterCv).mockResolvedValue({
        ...stored({ ...CONTENT, experiences }),
        ...cv,
      })
      return mountPage()
    }

    it('ne laisse écrire que son apport sur une mission du commercial', async () => {
      const wrapper = await mountWith([LINKED])
      await header(wrapper, 'Banque Ouest').trigger('click')

      expect(wrapper.text()).toContain('demandez à Victor Exemple pour les corriger')
      expect(wrapper.text()).toContain('ce client apparaît comme « Banque régionale »')
      expect(wrapper.findAll('label').map((l) => l.text())).not.toContain('Poste')
      expect(button(wrapper, 'Supprimer cette mission')).toBeUndefined()
      await field(wrapper, 'Contexte de l’équipe (facultatif)').setValue('Trois équipes')
      await submit(wrapper)

      expect(saved()[0]?.mission).toMatchObject({ id: 'm1', team_context: 'Trois équipes' })
    })

    it('annonce une mission à venir', async () => {
      const wrapper = await mountWith([], {
        upcoming_missions: [
          {
            client_name: 'Banque Ouest',
            project_name: 'Portail',
            role: 'Testeuse',
            start_on: '2027-02-01',
          },
        ],
      })

      expect(wrapper.get('.upcoming').text()).toContain('Testeuse, Banque Ouest')
      expect(wrapper.get('.upcoming').text()).toContain('le 01/02/2027')
    })

    it('ajoute une mission absente à sa place, tout de suite, et l’ouvre', async () => {
      vi.mocked(clientsApi.listClientNames).mockResolvedValue([
        { id: 'cl1', name: 'Banque Ouest', cv_name: null },
      ])
      const wrapper = await mountWith([LINKED, PREVIOUS])
      await button(wrapper, 'Ajouter une mission absente')!.trigger('click')
      await flushPromises()

      await field(wrapper, 'Client').setValue('cl1')
      expect(wrapper.get('#missing-mission-form').text()).toContain(
        'Vous avez déjà une mission chez Banque Ouest : « Portail », 03/2023 – En cours.',
      )
      await field(wrapper, 'Poste').setValue('Testeuse')
      await wrapper.get('[aria-label="Début, mois"]').setValue('05')
      await wrapper.get('[aria-label="Début, année"]').setValue('2020')
      await wrapper.get('[aria-label="Fin, mois"]').setValue('01')
      await wrapper.get('[aria-label="Fin, année"]').setValue('2020')
      await wrapper.get('#missing-mission-form').trigger('submit')
      expect(wrapper.text()).toContain('La fin doit suivre le début.')
      expect(cvApi.saveMasterCv).not.toHaveBeenCalled()

      await wrapper.get('[aria-label="Fin, mois"]').setValue('09')
      await wrapper.get('#missing-mission-form').trigger('submit')
      await flushPromises()

      expect(saved().map(({ title }) => title)).toEqual(['Développeuse', 'Apprentie', 'Testeuse'])
      expect(saved()[2]).toMatchObject({
        company: '',
        end_date: '2020-09-01',
        mission: { id: null, linked: false, client_id: 'cl1' },
      })
      expect(useToast().current.value?.text).toBe('Mission ajoutée à votre CV')
      expect(wrapper.get('.career--open').text()).toContain('Testeuse, Banque Ouest')
      expect(wrapper.get('.career--open').text()).toContain('il n’est pas nommé')
    })

    it('écrit librement un client absent de la liste', async () => {
      vi.mocked(clientsApi.listClientNames).mockResolvedValue([])
      const wrapper = await mountWith([])
      await button(wrapper, 'Ajouter une mission absente')!.trigger('click')
      await flushPromises()
      await field(wrapper, 'Client').setValue('other')
      await field(wrapper, 'Nom du client').setValue(' Client libre ')
      await field(wrapper, 'Poste').setValue('Testeuse')
      await wrapper.get('[aria-label="Début, mois"]').setValue('05')
      await wrapper.get('[aria-label="Début, année"]').setValue('2020')
      await wrapper.get('#missing-mission-form input[type="checkbox"]').setValue(true)
      expect(wrapper.text()).toContain('Votre commercial sera prévenu')
      await wrapper.get('#missing-mission-form').trigger('submit')
      await flushPromises()

      expect(saved()[0]).toMatchObject({
        company: 'Client libre',
        end_date: null,
        mission: { client_id: null },
      })
    })

    it('réunit deux missions après confirmation, avec de quoi annuler', async () => {
      const wrapper = await mountWith([LINKED, OWN])
      await header(wrapper, 'Développeuse').trigger('click')
      expect(wrapper.text()).toContain('Cette mission semble figurer deux fois.')

      await button(wrapper, 'Réunir')!.trigger('click')
      const dialog = wrapper.findAll('dialog').find((d) => d.text().includes('Réunir les deux'))!
      expect(dialog.text()).toContain('Développeuse, « Portail », 03/2023 – En cours')
      await dialog
        .findAll('button')
        .find((b) => b.text() === 'Réunir')!
        .trigger('click')
      await flushPromises()

      expect(saved()).toHaveLength(1)
      expect(saved()[0]).toMatchObject({ title: 'Développeuse', description: 'Refonte.' })
      expect(useToast().current.value?.text).toBe('Missions réunies')
      await useToast().current.value?.undo?.()
      await flushPromises()
      expect(saved()).toHaveLength(2)
    })

    it('garde les deux missions sans plus les signaler', async () => {
      const wrapper = await mountWith([LINKED, OWN])
      await header(wrapper, 'Ajoutée,').trigger('click')
      await button(wrapper, 'Garder les deux')!.trigger('click')
      await flushPromises()

      expect(saved()[1]?.mission?.kept_apart_from).toEqual(['m1'])
      expect(wrapper.text()).not.toContain('deux fois')
    })

    it('supprime une mission ajoutée, après confirmation', async () => {
      const wrapper = await mountWith([OWN])
      await header(wrapper, 'Ajoutée').trigger('click')
      await button(wrapper, 'Supprimer cette mission')!.trigger('click')
      expect(wrapper.text()).toContain('Supprimer cette mission ?')
      await button(wrapper, 'Supprimer la mission')!.trigger('click')
      await flushPromises()

      expect(saved()).toEqual([])
      expect(useToast().current.value?.text).toBe('Banque Ouest supprimée')
    })
  })
})
