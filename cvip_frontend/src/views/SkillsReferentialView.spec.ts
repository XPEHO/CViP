import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import type { Skill } from '@/api/referentials/skills.api'
import * as skillsApi from '@/api/referentials/skills.api'
import * as categoriesApi from '@/api/referentials/skill-categories.api'
import { ApiError } from '@/api/core/api-error'
import { useToast } from '@/composables/useToast'
import SkillsReferentialView from './SkillsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<(values: unknown) => Promise<unknown>>(),
  update: vi.fn<(id: string, values: unknown) => Promise<unknown>>(),
  merge: vi.fn<(id: string, target: string) => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/skills.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/referentials/skills.api')>()),
  skillsAdmin: api,
  setSkillCategory: vi.fn<() => Promise<unknown>>(),
  listSkillsToReview: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/skill-categories.api')
enableAutoUnmount(afterEach)

/** Fictitious skill of the referential, active and canonical by default. */
const skill = (values: Partial<Skill> = {}): Skill => ({
  id: 's1',
  name: 'React',
  kind: 'technical',
  category_id: 'c1',
  category: 'Front-end',
  active: true,
  merged_into_id: null,
  consultant_count: 2,
  needs_review: false,
  ...values,
})

const SKILLS = [
  skill(),
  skill({ id: 's2', name: 'ReactJS', merged_into_id: 's1', active: false }),
  skill({ id: 's3', name: 'React.js', category: null, category_id: null, consultant_count: 1 }),
  skill({ id: 's5', name: 'Cobol', active: false }),
]

/** Router of a page alone, which reads what the address asks of it. */
const newRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<p />' } }],
  })

/** Mounts the tab in the page, so that its windows and menus work. */
async function mountPage() {
  const wrapper = mount(SkillsReferentialView, {
    attachTo: document.body,
    global: { plugins: [newRouter()], stubs: { RouterLink: true } },
  })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>

/** Names of the skills shown in the table. */
const shownNames = (wrapper: Wrapper) =>
  wrapper.findAll('tbody tr').map((row) => row.get('th .name').text())

/** Runs an action of the menu of a skill. */
async function act(wrapper: Wrapper, name: string, action: string): Promise<void> {
  await wrapper.get(`button[aria-label="Actions sur ${name}"]`).trigger('click')
  await flushPromises()
  const item = wrapper.findAll('[role="menuitem"]').find((entry) => entry.text() === action)
  await item!.trigger('click')
  await flushPromises()
}

/** Button of the page by its text. */
const textButton = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((button) => button.text() === text)!

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  vi.mocked(skillsApi.listSkillsToReview).mockResolvedValue([])
  useToast().dismiss()
  api.list.mockResolvedValue(SKILLS)
  vi.mocked(categoriesApi.listSkillCategories).mockResolvedValue([
    { id: 'c1', name: 'Front-end', name_en: null, skill_count: 2 },
    { id: 'c2', name: 'Outils', name_en: null, skill_count: 0 },
  ])
})

describe('SkillsReferentialView', () => {
  it('liste les compétences avec leur usage, et les doublons fusionnés en synonymes', async () => {
    const wrapper = await mountPage()

    expect(shownNames(wrapper)).toEqual(['React', 'React.js', 'Cobol'])
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('Aussi : ReactJS')
    expect(rows[0]!.text()).toContain('2 consultants')
    expect(rows[1]!.text()).toContain('Sans catégorie')
    expect(rows[2]!.text()).toContain('Désactivée')
  })

  it('filtre les compétences sans catégorie et les désactivées', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#referential-filter').setValue('none')
    expect(shownNames(wrapper)).toEqual(['React.js'])
    await wrapper.get('#referential-filter').setValue('off')
    expect(shownNames(wrapper)).toEqual(['Cobol'])
  })

  it('n’enregistre que ce qui a changé dans la fenêtre', async () => {
    const wrapper = await mountPage()

    await act(wrapper, 'React', 'Modifier')
    await wrapper.get('#skill-category').setValue('c2')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('s1', { category_id: 'c2' })
    expect(useToast().current.value?.text).toBe('Enregistré')
  })

  it('garde la fenêtre ouverte et dit pourquoi un enregistrement est refusé', async () => {
    api.create.mockRejectedValue(new ApiError('SKILL_DUPLICATE', 409, 'refus'))
    const wrapper = await mountPage()

    await textButton(wrapper, 'Nouvelle compétence').trigger('click')
    await wrapper.get('#skill-name').setValue('React')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('dialog[open] [role="alert"]').exists()).toBe(true)
  })

  it('désactive après confirmation, et « Annuler » réactive', async () => {
    const wrapper = await mountPage()

    await act(wrapper, 'React', 'Désactiver')
    expect(api.update).not.toHaveBeenCalled()
    await textButton(wrapper, 'Désactiver').trigger('click')
    await flushPromises()
    expect(api.update).toHaveBeenLastCalledWith('s1', { active: false })

    await useToast().current.value?.undo?.()
    expect(api.update).toHaveBeenLastCalledWith('s1', { active: true })
  })

  it('fusionne après le choix de la compétence conservée, proposée d’après son nom', async () => {
    const wrapper = await mountPage()

    await act(wrapper, 'React.js', 'Fusionner avec une autre')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(api.merge).toHaveBeenCalledWith('s3', 's1')
  })

  it('change la catégorie de plusieurs compétences, et « Annuler » rend à chacune la sienne', async () => {
    const wrapper = await mountPage()

    await wrapper.get('input[aria-label="Choisir React"]').setValue(true)
    await wrapper.get('input[aria-label="Choisir React.js"]').setValue(true)
    await textButton(wrapper, 'Changer de catégorie').trigger('click')
    await wrapper.get('#assigned-category').setValue('c2')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()
    expect(skillsApi.setSkillCategory).toHaveBeenLastCalledWith(['s1', 's3'], 'c2')

    await useToast().current.value?.undo?.()
    expect(skillsApi.setSkillCategory).toHaveBeenCalledWith(['s1'], 'c1')
    expect(skillsApi.setSkillCategory).toHaveBeenCalledWith(['s3'], null)
  })

  it('met en tête les compétences à vérifier, avec leur auteur, et les valide à l’enregistrement', async () => {
    api.list.mockResolvedValue([skill({ needs_review: true })])
    vi.mocked(skillsApi.listSkillsToReview).mockResolvedValue([
      { id: 's1', name: 'React', author_name: 'Camille Exemple', author_consultant_id: null },
    ])
    const wrapper = await mountPage()

    expect(wrapper.get('[aria-labelledby="to-check-title"]').text()).toContain('Camille Exemple')
    await wrapper.get('button[aria-label="Vérifier React"]').trigger('click')
    await flushPromises()
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('s1', { needs_review: false })
  })
})
