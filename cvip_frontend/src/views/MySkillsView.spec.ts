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

/** Serves a CV holding these skills. */
function serve(skills: CvContent['skills']): void {
  vi.mocked(cvApi.getMasterCv).mockResolvedValue({
    content: { ...cv(), skills },
    updated_at: '',
    confirmed_at: null,
  })
}

/** Skills of two categories interleaved, and one without a category. */
const CATEGORIZED: CvContent['skills'] = [
  { name: 'Scrum', category: 'Agilité', level: null, years: null },
  { name: 'Vue.js', category: 'Front-end', level: null, years: null },
  { name: 'Kanban', category: 'Agilité', level: null, years: null },
  { name: 'Excel', category: null, level: null, years: null },
]

/** `count` skills of one category, named `S1` to `Sn`. */
const many = (count: number): CvContent['skills'] =>
  Array.from({ length: count }, (_, i) => ({
    name: `S${i + 1}`,
    category: 'Data',
    level: null,
    years: null,
  }))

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
    name: null,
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

/** Names of the skills shown, from top to bottom. */
const shownNames = (wrapper: Awaited<ReturnType<typeof mountPage>>) =>
  wrapper.findAll('.skill-row__name').map((name) => name.text())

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
    vi.mocked(skillsApi.suggestSkills).mockResolvedValue([])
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

  it('regroupe les compétences par catégorie, un titre par groupe', async () => {
    serve(CATEGORIZED)
    const wrapper = await mountPage()

    expect(wrapper.findAll('.skill-group__title').map((title) => title.text())).toEqual([
      'Agilité',
      'Front-end',
      'Autres compétences',
    ])
    expect(shownNames(wrapper)).toEqual(['Scrum', 'Kanban', 'Vue.js', 'Excel'])
  })

  it('déplace une compétence dans son groupe seulement', async () => {
    serve(CATEGORIZED)
    const wrapper = await mountPage()

    await button(wrapper, 'Monter la compétence Vue.js').trigger('click')
    await button(wrapper, 'Descendre la compétence Kanban').trigger('click')
    await flushPromises()
    expect(cvApi.saveMasterCv).not.toHaveBeenCalled()

    await button(wrapper, 'Monter la compétence Kanban').trigger('click')
    await flushPromises()

    expect(lastSaved().skills.map((s) => s.name)).toEqual(['Kanban', 'Vue.js', 'Scrum', 'Excel'])
    expect(shownNames(wrapper)).toEqual(['Kanban', 'Scrum', 'Vue.js', 'Excel'])
    expect(document.activeElement?.id).toBe('skill-up-0')
  })

  it('suit la compétence ouverte dans le panneau quand elle change de place', async () => {
    serve(CATEGORIZED)
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier « Kanban »').trigger('click')
    await button(wrapper, 'Monter la compétence Kanban').trigger('click')
    await flushPromises()
    await wrapper.get('#skill-years').setValue('3')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(lastSaved().skills[0]).toEqual({ name: 'Kanban', level: null, years: 3 })
  })

  it('vide le panneau quand la compétence qu’il modifie est retirée', async () => {
    serve(many(3))
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier « S2 »').trigger('click')
    await button(wrapper, 'Retirer « S2 »').trigger('click')
    await flushPromises()

    expect(wrapper.get('#skill-form-title').text()).toBe('Ajouter depuis le référentiel')
    expect((wrapper.get('#skill-name').element as HTMLInputElement).value).toBe('')
  })

  it('suit la compétence modifiée quand une compétence placée avant elle est retirée', async () => {
    serve(many(3))
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier « S2 »').trigger('click')
    await button(wrapper, 'Retirer « S1 »').trigger('click')
    await flushPromises()
    await wrapper.get('#skill-years').setValue('4')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(lastSaved().skills.map((s) => [s.name, s.years])).toEqual([
      ['S2', 4],
      ['S3', null],
    ])
  })

  it('n’envoie qu’un retrait à la fois, le panneau restant sur sa compétence', async () => {
    serve(many(3))
    const wrapper = await mountPage()
    let answer = () => {}
    vi.mocked(cvApi.saveMasterCv).mockImplementation(
      (_, content) =>
        new Promise((resolve) => {
          answer = () => resolve({ content, updated_at: '', confirmed_at: null })
        }),
    )

    await button(wrapper, 'Modifier « S3 »').trigger('click')
    await button(wrapper, 'Retirer « S1 »').trigger('click')
    await button(wrapper, 'Retirer « S1 »').trigger('click')
    answer()
    await flushPromises()

    expect(cvApi.saveMasterCv).toHaveBeenCalledTimes(1)
    expect(wrapper.get('#skill-form-title').text()).toBe('Modifier « S3 »')
  })

  it('signale les flèches sans effet, au bord d’une catégorie', async () => {
    serve(CATEGORIZED)
    const wrapper = await mountPage()
    /** Whether the button of this name is announced as unavailable. */
    const off = (name: string) => button(wrapper, name).attributes('aria-disabled') === 'true'

    expect(off('Monter la compétence Scrum')).toBe(true)
    expect(off('Descendre la compétence Scrum')).toBe(false)
    expect(off('Descendre la compétence Kanban')).toBe(true)
    expect(off('Monter la compétence Excel')).toBe(true)
    expect(off('Descendre la compétence Excel')).toBe(true)
    expect(off('Monter la catégorie Agilité')).toBe(true)
    expect(off('Descendre la catégorie Agilité')).toBe(false)
    expect(off('Descendre la catégorie Autres compétences')).toBe(true)
  })

  it('déplace une catégorie entière, le panneau et le focus suivant', async () => {
    serve(CATEGORIZED)
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier « Scrum »').trigger('click')
    await button(wrapper, 'Monter la catégorie Front-end').trigger('click')
    await flushPromises()

    expect(lastSaved().skills.map((s) => s.name)).toEqual(['Vue.js', 'Scrum', 'Kanban', 'Excel'])
    expect(wrapper.get('output').text()).toBe('Ordre enregistré.')
    expect(document.activeElement?.id).toBe('category-up-0')
    await wrapper.get('#skill-years').setValue('3')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(lastSaved().skills[1]).toEqual({ name: 'Scrum', level: null, years: 3 })
  })

  it('ne propose pas de déplacer la seule catégorie', async () => {
    serve(many(3))
    const wrapper = await mountPage()

    expect(button(wrapper, 'Monter la catégorie Data')).toBeUndefined()
  })

  it('déplie la liste quand une catégorie descend sous la limite', async () => {
    serve([...CATEGORIZED.slice(0, 1), ...many(12)])
    const wrapper = await mountPage()

    await button(wrapper, 'Descendre la catégorie Agilité').trigger('click')
    await flushPromises()

    expect(shownNames(wrapper).at(-1)).toBe('Scrum')
    expect(document.activeElement?.id).toBe('category-down-1')
  })

  it('déplie la liste quand la compétence modifiée change de catégorie', async () => {
    serve([...many(11), { name: 'Jira', category: 'Outils', level: null, years: null }])
    const wrapper = await mountPage()
    vi.mocked(cvApi.saveMasterCv).mockImplementation((_, content) => {
      // The referential gives the new name its own category.
      const skills = content.skills.map((skill) =>
        skill.name === 'Confluence' ? { ...skill, category: 'Outils' } : skill,
      )
      return Promise.resolve({
        content: { ...content, skills },
        updated_at: '',
        confirmed_at: null,
      })
    })

    await button(wrapper, 'Modifier « S2 »').trigger('click')
    await wrapper.get('#skill-name').setValue('Confluence')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(shownNames(wrapper)).toContain('Confluence')
  })

  it('garde le focus sur la compétence quand le déplacement échoue', async () => {
    const wrapper = await mountPage()
    vi.mocked(cvApi.saveMasterCv).mockRejectedValue(
      new ApiError('NETWORK_ERROR', 0, 'Serveur injoignable.'),
    )

    await button(wrapper, 'Descendre la compétence Vue.js').trigger('click')
    await flushPromises()

    expect(document.activeElement?.id).toBe('skill-down-0')
  })

  it('replie une liste longue et l’affiche en entier à la demande', async () => {
    serve(many(12))
    const wrapper = await mountPage()

    expect(shownNames(wrapper)).toHaveLength(8)
    const more = wrapper.get('.skill-list__more')
    expect(more.text()).toBe('Afficher les 4 autres compétences')
    expect(more.attributes('aria-expanded')).toBe('false')

    await more.trigger('click')

    expect(shownNames(wrapper)).toHaveLength(12)
    expect(more.text()).toBe('Réduire la liste')
    expect(more.attributes('aria-expanded')).toBe('true')
  })

  it('ne replie pas pour une seule compétence de plus', async () => {
    serve(many(9))
    const wrapper = await mountPage()

    expect(shownNames(wrapper)).toHaveLength(9)
    expect(wrapper.find('.skill-list__more').exists()).toBe(false)
  })

  it('déplie la liste quand une compétence descend sous la limite', async () => {
    serve(many(12))
    const wrapper = await mountPage()

    await button(wrapper, 'Descendre la compétence S8').trigger('click')
    await flushPromises()

    expect(shownNames(wrapper)).toHaveLength(12)
    expect(document.activeElement?.id).toBe('skill-down-8')
  })

  it('déplie la liste pour montrer la compétence ajoutée', async () => {
    serve(many(12))
    const wrapper = await mountPage()

    await wrapper.get('#skill-name').setValue('Kafka')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(shownNames(wrapper)).toContain('Kafka')
  })

  it('explique ce qui est calculé et ce qui est déclaré', async () => {
    const wrapper = await mountPage()

    const panel = wrapper.get('[aria-labelledby="skill-calculation-title"]')
    expect(panel.get('h2').text()).toBe('Comment c’est calculé')
    expect(panel.text()).toContain('déduits des expériences')
    expect(panel.text()).toContain('Le niveau est déclaratif')
  })

  it('montre la catégorie et le nombre de consultants de chaque compétence cherchée', async () => {
    vi.mocked(skillsApi.suggestSkills).mockResolvedValue([
      { id: 's1', name: 'Kubernetes', kind: 'technical', category: 'Outils', consultant_count: 31 },
    ])
    const wrapper = await mountPage()

    await wrapper.get('#skill-name').setValue('kub')
    await flushPromises()
    const option = wrapper.get('[role="option"]')
    expect(option.text()).toBe('Kubernetes Outils · 31 consultants')
    await option.trigger('click')

    expect((wrapper.get('#skill-name').element as HTMLInputElement).value).toBe('Kubernetes')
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
