import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import * as levelsApi from '@/api/referentials/skill-levels.api'
import * as categoriesApi from '@/api/referentials/skill-categories.api'
import * as skillsApi from '@/api/referentials/skills.api'
import SortableList from '@/components/SortableList.vue'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import MySkillsView from './MySkillsView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/referentials/skill-levels.api')
vi.mock('@/api/referentials/skills.api')
vi.mock('@/api/referentials/skill-categories.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const CONTENT: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: '',
  ai_expertise: '',
  skills: [
    { name: 'Vue.js', category: 'Front-end', level: 5, years: 6 },
    { name: 'CSS', category: 'Front-end', level: null, years: null },
    { name: 'Kanban', category: 'Méthodes', level: null, years: null },
  ],
  languages: [],
  education: [],
  certifications: [],
  experiences: [
    {
      kind: 'mission',
      company: 'Client fictif',
      title: 'Développeuse',
      start_date: '2023-01-01',
      end_date: '2024-12-01',
      description: '',
      skills: ['Vue.js', 'Kafka'],
    },
  ],
  sectors: [],
  interests: '',
}

/** Level of the fictitious scale. */
const level = (rank: number, label_fr: string) => ({
  id: `l${rank}`,
  label_fr,
  label_en: null,
  rank,
  active: true,
})

/** Referential skill as suggested. */
const suggestion = (name: string, category: string | null = 'Data') => ({
  id: name,
  name,
  kind: 'technical' as const,
  category,
  consultant_count: 2,
})

/** Mounts the page for a consultant and waits for the CV. */
async function mountPage(address = '/') {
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
    routes: [{ path: '/', component: MySkillsView }],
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

/** Button found by its accessible name. */
const button = (wrapper: Wrapper, name: string) =>
  wrapper.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()) === name)

/** Skills sent by the last save. */
const saved = () => vi.mocked(cvApi.saveMasterCv).mock.lastCall![1].skills

/** Types in the search field and waits for the referential. */
async function search(wrapper: Wrapper, query: string) {
  await wrapper.get('#skill-search').setValue(query)
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
}

enableAutoUnmount(afterEach)

describe('MySkillsView', () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetAllMocks()
    useToast().dismiss()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: structuredClone(CONTENT),
      updated_at: 'v0',
      confirmed_at: null,
    })
    vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) => ({
      content: JSON.parse(JSON.stringify(content)) as CvContent,
      updated_at: 'v1',
      confirmed_at: null,
    }))
    vi.mocked(levelsApi.listSkillLevels).mockResolvedValue([
      level(1, 'Notions'),
      level(2, 'Pratique'),
      level(5, 'Expert'),
    ])
    vi.mocked(skillsApi.suggestSkills).mockResolvedValue([])
    vi.mocked(categoriesApi.listSkillCategories).mockResolvedValue([])
  })

  it('met le curseur dans la saisie quand « Créer » le demande', async () => {
    await mountPage('/?faire=ajouter')

    expect(document.activeElement?.id).toBe('skill-search')
  })

  it('range les compétences par catégorie, avec leur niveau et leur usage à la demande', async () => {
    const wrapper = await mountPage()

    expect(wrapper.findAll('.skills__category h2').map((title) => title.text())).toEqual([
      'Front-end 2',
      'Méthodes 1',
    ])
    expect(wrapper.text()).toContain(
      '3 compétences. Chaque changement est enregistré tout de suite.',
    )
    const [vue, css] = wrapper.findAll('.skill')
    expect(vue!.text()).not.toContain('Dans 1 expérience')
    expect(vue!.get('.skill__level').text()).toBe('Expert')
    expect(css!.get('.skill__level').text()).toBe('À choisir')
    expect(button(wrapper, 'Enregistrer')).toBeUndefined()

    await button(wrapper, 'Ce que dit mon parcours')!.trigger('click')
    expect(vue!.text()).toContain('Dans 1 expérience, 2 ans')
  })

  it('ajoute une compétence du référentiel et l’enregistre aussitôt', async () => {
    vi.mocked(skillsApi.suggestSkills).mockResolvedValue([suggestion('Scrum', 'Méthodes')])
    const wrapper = await mountPage()

    await search(wrapper, 'scr')
    await button(wrapper, 'Ajouter Scrum')!.trigger('click')
    await flushPromises()

    expect(saved().at(-1)).toEqual({ name: 'Scrum', level: null, years: null })
    expect(useToast().current.value?.text).toBe('Scrum ajoutée. Indiquez votre niveau.')
    expect((wrapper.get('#skill-search').element as HTMLInputElement).value).toBe('')
  })

  it('montre une compétence déjà renseignée et y mène', async () => {
    vi.mocked(skillsApi.suggestSkills).mockResolvedValue([suggestion('Vue.js', 'Front-end')])
    const wrapper = await mountPage()

    await search(wrapper, 'vue')

    expect(wrapper.get('.results').text()).toContain('Déjà dans votre CV')
    expect(wrapper.get('.results').text()).toContain('Expert, 6 ans')
    expect(button(wrapper, 'Ajouter Vue.js')).toBeUndefined()
    await button(wrapper, 'Voir Vue.js dans votre CV')!.trigger('click')
    await flushPromises()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Notions')
    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
  })

  it('propose de créer une compétence qui n’existe pas', async () => {
    const wrapper = await mountPage()

    vi.mocked(skillsApi.resolveSkill).mockResolvedValue({
      ...suggestion('Bun', 'Autres'),
      category_id: null,
      needs_review: true,
      active: true,
      merged_into_id: null,
    })

    await search(wrapper, 'Bun')
    await button(wrapper, 'Créer « Bun »')!.trigger('click')
    await flushPromises()
    expect(skillsApi.resolveSkill).toHaveBeenCalledWith('Bun', null)

    expect(saved().at(-1)).toEqual({ name: 'Bun', level: null, years: null })
  })

  it('ajoute en un geste une compétence citée dans le parcours', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Ajouter Kafka, citée dans votre parcours')!.trigger('click')
    await flushPromises()

    expect(saved().map((skill) => skill.name)).toEqual(['Vue.js', 'CSS', 'Kanban', 'Kafka'])
  })

  it('enregistre le niveau choisi et les années saisies', async () => {
    const wrapper = await mountPage()
    const css = () => wrapper.findAll('.skill')[1]!

    await css().get('[aria-label="Pratique"]').trigger('click')
    await flushPromises()
    expect(saved()[1]).toMatchObject({ name: 'CSS', level: 2 })

    await css().get('[aria-label="Années de pratique, CSS"]').setValue('3')
    await flushPromises()
    expect(saved()[1]).toMatchObject({ name: 'CSS', level: 2, years: 3 })
    expect(css().get('[aria-label="Pratique"]').attributes('aria-pressed')).toBe('true')
  })

  it('retire une compétence après confirmation, avec de quoi annuler', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Retirer CSS')!.trigger('click')
    expect(wrapper.text()).toContain('Les commerciaux ne vous trouveront plus en la cherchant.')
    await button(wrapper, 'Retirer la compétence')!.trigger('click')
    await flushPromises()

    expect(saved().map((skill) => skill.name)).toEqual(['Vue.js', 'Kanban'])
    await useToast().current.value?.undo?.()
    await flushPromises()
    expect(saved().map((skill) => skill.name)).toEqual(['Vue.js', 'CSS', 'Kanban'])
  })

  it('déplace une catégorie, ou une compétence dans la sienne', async () => {
    const wrapper = await mountPage()
    const [categories, frontEnd] = wrapper.findAllComponents(SortableList)

    categories!.vm.$emit('move', 1, 0)
    await flushPromises()
    expect(saved().map((skill) => skill.name)).toEqual(['Kanban', 'Vue.js', 'CSS'])

    frontEnd!.vm.$emit('move', 0, 1)
    await flushPromises()
    expect(useToast().current.value?.text).toBe('Ordre enregistré')
  })

  it('explique comment les durées sont calculées', async () => {
    const wrapper = await mountPage()

    const toggle = button(wrapper, 'Ce que dit mon parcours')!
    expect(toggle.attributes('aria-expanded')).toBe('false')

    await toggle.trigger('click')

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('#calculation').text()).toContain(
      'les mois qui se chevauchent comptent une fois',
    )
  })

  it('n’ajoute pas deux fois une compétence que le référentiel rend sous un autre nom', async () => {
    const wrapper = await mountPage()
    vi.mocked(skillsApi.resolveSkill).mockResolvedValue({
      ...suggestion('Vue.js', 'Front-end'),
      category_id: null,
      needs_review: false,
      active: true,
      merged_into_id: null,
    })

    await search(wrapper, 'VueJS framework')
    await button(wrapper, 'Créer « VueJS framework »')!.trigger('click')
    await flushPromises()

    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
    expect(useToast().current.value?.text).toBe('Vue.js est déjà sur votre CV')
  })
})
