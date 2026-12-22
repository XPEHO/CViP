import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import * as levelsApi from '@/api/referentials/skill-levels.api'
import * as skillsApi from '@/api/referentials/skills.api'
import { ApiError } from '@/api/core/api-error'
import { useSessionStore } from '@/stores/session'
import MySkillsView from './MySkillsView.vue'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/referentials/skill-levels.api')
vi.mock('@/api/referentials/skills.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

/** Fictitious CV with two skills. */
function cv(): CvContent {
  return {
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: '',
    years_of_experience: null,
    summary: '',
    ai_expertise: '',
    skills: [
      { name: 'Vue.js', level: 5, years: 6 },
      { name: 'Scrum', level: null, years: 1 },
    ],
    languages: [],
    education: [],
    certifications: [],
    experiences: [],
    sectors: [],
    interests: '',
  }
}

/** Same CV with two past experiences citing Vue.js and Kafka, 2019 to 2022 and 2021 to 2023. */
function withExperiences(): CvContent {
  /** Past experience with only what the calculation reads. */
  const experience = (start_date: string, end_date: string, skills: string[]) => ({
    kind: 'mission' as const,
    company: 'Client fictif',
    title: 'Développeur',
    start_date,
    end_date,
    description: '',
    skills,
  })
  return {
    ...cv(),
    experiences: [
      experience('2019-01-01', '2021-12-31', ['Vue.js', 'Kafka']),
      experience('2021-01-01', '2022-12-31', ['vue.js', 'Kafka', 'Docker']),
    ],
  }
}

/** Level of the fictitious scale. */
const level = (rank: number, label_fr: string) => ({
  id: `l${rank}`,
  label_fr,
  label_en: null,
  rank,
  active: true,
})

/** Mounts the page for a consultant and waits for the CV. */
async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'camille@example.org',
    roles: ['consultant'],
    consultant_id: 'c1',
    must_change_password: false,
    capabilities: [],
  }
  const wrapper = mount(MySkillsView, { attachTo: document.body, global: { plugins: [pinia] } })
  await flushPromises()
  return wrapper
}

/** Button found by its accessible name. */
const button = (wrapper: Awaited<ReturnType<typeof mountPage>>, name: string) =>
  wrapper.findAll('button').find((b) => (b.attributes('aria-label') ?? b.text()) === name)!

/** Content sent by the last save. */
const lastSaved = () => vi.mocked(cvApi.saveMasterCv).mock.lastCall![1]

describe('MySkillsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: cv(),
      updated_at: '',
      confirmed_at: null,
    })
    vi.mocked(cvApi.saveMasterCv).mockImplementation((_, content) =>
      Promise.resolve({ content, updated_at: '', confirmed_at: null }),
    )
    vi.mocked(levelsApi.listSkillLevels).mockResolvedValue([
      level(1, 'Notions'),
      level(5, 'Expert'),
    ])
    vi.mocked(skillsApi.suggestSkillNames).mockResolvedValue([])
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('liste les compétences dans l’ordre du CV, niveau écrit en texte', async () => {
    const wrapper = await mountPage()

    expect(wrapper.get('h1').text()).toBe('Mes compétences')
    expect(wrapper.get('.page-header__subtitle').text()).toContain('2 compétences déclarées')
    const rows = wrapper.findAll('.skill-row')
    expect(rows.map((row) => row.get('.skill-row__name').text())).toEqual(['Vue.js', 'Scrum'])
    expect(rows[0]!.get('.meter__text').text()).toBe('Expert')
    expect(rows[0]!.text()).toContain('6 ans')
    expect(rows[1]!.get('.meter__text').text()).toBe('Niveau non précisé')
    expect(rows[1]!.text()).toContain('1 an')
    expect(rows[0]!.get('.skill-row__years').text()).toBe('6 ans de pratique')
    expect(wrapper.get('.legend').text()).toBe('Niveaux : 1\u00a0Notions · 5\u00a0Expert')
  })

  it('ajoute une compétence du référentiel avec son niveau et ses années', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#skill-name').setValue('Kafka')
    await wrapper.get('#skill-level').setValue('1')
    await wrapper.get('#skill-years').setValue('2')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(cvApi.saveMasterCv).toHaveBeenCalledWith('c1', expect.anything())
    expect(lastSaved().skills.at(-1)).toEqual({ name: 'Kafka', level: 1, years: 2 })
    expect(wrapper.get('output').text()).toBe('Compétence ajoutée.')
    expect((wrapper.get('#skill-name').element as HTMLInputElement).value).toBe('')
  })

  it('refuse une compétence déjà déclarée, avec le message à côté du champ', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#skill-name').setValue(' vue.JS')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#skill-name').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#skill-name-error').text()).toBe('Cette compétence est déjà déclarée.')
    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
  })

  it('modifie une compétence dans le panneau, à sa place', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier « Vue.js »').trigger('click')
    expect(wrapper.get('#skill-form-title').text()).toBe('Modifier « Vue.js »')
    expect(document.activeElement?.id).toBe('skill-name')
    await wrapper.get('#skill-years').setValue('7')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(lastSaved().skills[0]).toEqual({ name: 'Vue.js', level: 5, years: 7 })
    expect(wrapper.get('output').text()).toBe('Compétence modifiée.')
    expect(wrapper.get('#skill-form-title').text()).toBe('Ajouter depuis le référentiel')
  })

  it('retire une compétence', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Retirer « Scrum »').trigger('click')
    await flushPromises()

    expect(lastSaved().skills.map((s) => s.name)).toEqual(['Vue.js'])
    expect(wrapper.get('output').text()).toBe('Compétence retirée.')
  })

  it('déplace une compétence et garde le focus sur son bouton', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Descendre la compétence Vue.js').trigger('click')
    await flushPromises()

    expect(lastSaved().skills.map((s) => s.name)).toEqual(['Scrum', 'Vue.js'])
    expect(wrapper.get('output').text()).toBe('Ordre enregistré.')
    expect(document.activeElement?.id).toBe('skill-down-1')
  })

  it('n’enregistre rien quand la compétence est déjà au bord de la liste', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Monter la compétence Vue.js').trigger('click')
    await flushPromises()

    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()
  })

  it('reste utilisable sans l’échelle des niveaux', async () => {
    vi.mocked(levelsApi.listSkillLevels).mockRejectedValue(
      new ApiError('NETWORK_ERROR', 0, 'Serveur injoignable.'),
    )
    const wrapper = await mountPage()

    expect(wrapper.findAll('.meter__text')[0]!.text()).toBe('Niveau 5/5')
    expect(wrapper.find('.legend').exists()).toBe(false)
  })

  it('indique dans combien d’expériences chaque compétence est citée, et sur quelle durée', async () => {
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: withExperiences(),
      updated_at: '',
      confirmed_at: null,
    })
    const wrapper = await mountPage()

    const rows = wrapper.findAll('.skill-row')
    expect(rows[0]!.get('.skill-row__usage').text()).toBe('Dans 2 expériences, 4 ans')
    expect(rows[1]!.find('.skill-row__usage').exists()).toBe(false)
  })

  it('propose les compétences des expériences non déclarées et prépare leur ajout', async () => {
    vi.mocked(cvApi.getMasterCv).mockResolvedValue({
      content: withExperiences(),
      updated_at: '',
      confirmed_at: null,
    })
    const wrapper = await mountPage()

    const suggestions = wrapper.get('[aria-labelledby="skill-suggestions-title"]')
    expect(suggestions.get('h2').text()).toBe('Repérées dans vos expériences')
    const buttons = suggestions.findAll('button')
    expect(buttons.map((b) => b.text())).toEqual([
      '+Ajouter Kafka · 2 expériences',
      '+Ajouter Docker · 1 expérience',
    ])
    await buttons[0]!.trigger('click')
    await flushPromises()

    expect((wrapper.get('#skill-name').element as HTMLInputElement).value).toBe('Kafka')
    expect((wrapper.get('#skill-years').element as HTMLInputElement).value).toBe('4')
    expect(document.activeElement?.id).toBe('skill-level')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(lastSaved().skills.at(-1)).toEqual({ name: 'Kafka', level: null, years: 4 })
    expect(wrapper.get('[aria-labelledby="skill-suggestions-title"]').text()).not.toContain('Kafka')
  })

  it('affiche l’erreur du serveur quand le CV ne se charge pas', async () => {
    vi.mocked(cvApi.getMasterCv).mockRejectedValue(
      new ApiError('CONSULTANT_NOT_FOUND', 404, 'Consultant introuvable.'),
    )
    const wrapper = await mountPage()

    expect(wrapper.get('output').text()).toBe('Consultant introuvable.')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
