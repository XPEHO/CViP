import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { Skill } from '@/api/referentials/skills.api'
import { ApiError } from '@/api/core/api-error'
import SkillsReferentialView from './SkillsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<() => Promise<unknown>>(),
  update: vi.fn<() => Promise<unknown>>(),
  merge: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/skills.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/referentials/skills.api')>()),
  skillsAdmin: api,
}))

/** Fictitious skill of the referential, active and canonical by default. */
function skill(values: Partial<Skill> = {}): Skill {
  return {
    id: 's1',
    name: 'React',
    kind: 'technical',
    category: 'Front-end',
    active: true,
    merged_into_id: null,
    ...values,
  }
}

const SKILLS: Skill[] = [
  skill(),
  skill({ id: 's2', name: 'ReactJS', merged_into_id: 's1', active: false }),
  skill({ id: 's3', name: 'React.js', category: null }),
  skill({ id: 's4', name: 'Scrum', kind: 'functional', category: 'Méthodes' }),
  skill({ id: 's5', name: 'Cobol', category: null, active: false }),
]

/** Mounts the tab on the referential, attached to the document so that focus can be checked. */
async function mountPage(skills: Skill[] = SKILLS) {
  api.list.mockResolvedValue(skills)
  const wrapper = mount(SkillsReferentialView, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>

/** Button of the page by its accessible name. */
const button = (wrapper: Wrapper, name: string) => wrapper.get(`button[aria-label="${name}"]`)

/** Names of the skills shown in the table. */
const shownNames = (wrapper: Wrapper) =>
  wrapper.findAll('tbody tr').map((row) => row.get('th .name').text())

describe('SkillsReferentialView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('liste les compétences avec type, catégorie, synonymes et statut', async () => {
    const wrapper = await mountPage()

    expect(api.list).toHaveBeenCalledOnce()
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(4)
    expect(rows[0]!.text()).toContain('React')
    expect(rows[0]!.text()).toContain('Technique')
    expect(rows[0]!.text()).toContain('Front-end')
    expect(rows[0]!.text()).toContain('ReactJS')
    expect(rows[0]!.text()).toContain('Active')
    expect(rows[1]!.text()).toContain('Aucune')
    expect(rows[2]!.text()).toContain('Fonctionnelle')
    expect(rows[3]!.text()).toContain('Désactivée')
    expect(wrapper.text()).toContain('4 compétences')
  })

  it('filtre par nom, catégorie ou synonyme', async () => {
    const wrapper = await mountPage()

    await wrapper.get('#referential-search').setValue('méthodes')
    expect(shownNames(wrapper)).toEqual(['Scrum'])
    expect(wrapper.text()).toContain('1 compétence sur 4')

    await wrapper.get('#referential-search').setValue('reactjs')
    expect(shownNames(wrapper)).toEqual(['React'])

    await wrapper.get('#referential-search').setValue('introuvable')
    expect(shownNames(wrapper)).toEqual([])
    expect(wrapper.text()).toContain('Aucun résultat pour cette recherche.')
  })

  it('ajoute une compétence, catégorie vide envoyée comme absente', async () => {
    api.create.mockResolvedValue(skill({ id: 's9', name: 'Kafka' }))
    const wrapper = await mountPage()

    await wrapper.get('#skill-name').setValue('  Kafka ')
    await wrapper.get('#skill-kind').setValue('technical')
    await wrapper.get('#skill-category').setValue('  ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledWith({ name: 'Kafka', kind: 'technical', category: null })
    expect(api.list).toHaveBeenCalledTimes(2)
    expect(wrapper.get('output').text()).toBe('« Kafka » est ajoutée au référentiel.')
    expect((wrapper.get('#skill-name').element as HTMLInputElement).value).toBe('')
  })

  it('renomme une compétence et change sa catégorie, puis rend le focus au bouton', async () => {
    api.update.mockResolvedValue(skill({ name: 'React Native' }))
    const wrapper = await mountPage()

    const edit = button(wrapper, 'Modifier React')
    await edit.trigger('click')
    await flushPromises()
    expect(wrapper.get('#skill-form-title').text()).toBe('Modifier « React »')
    expect(document.activeElement).toBe(wrapper.get('#skill-form-title').element)
    expect((wrapper.get('#skill-category').element as HTMLInputElement).value).toBe('Front-end')

    await wrapper.get('#skill-name').setValue('React Native')
    await wrapper.get('#skill-category').setValue('Mobile')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.update).toHaveBeenCalledWith('s1', {
      name: 'React Native',
      kind: 'technical',
      category: 'Mobile',
    })
    expect(wrapper.get('output').text()).toBe('« React Native » est enregistrée.')
    expect(wrapper.get('#skill-form-title').text()).toBe('Nouvelle compétence')
    expect(document.activeElement).toBe(edit.element)
  })

  it('annuler la modification revient au formulaire d’ajout', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Modifier Scrum').trigger('click')
    await flushPromises()
    await wrapper
      .findAll('form button')
      .find((item) => item.text() === 'Annuler')!
      .trigger('click')
    await flushPromises()

    expect(wrapper.get('#skill-form-title').text()).toBe('Nouvelle compétence')
    expect((wrapper.get('#skill-name').element as HTMLInputElement).value).toBe('')
    expect(api.update).not.toHaveBeenCalled()
  })

  it('désactive puis réactive une compétence', async () => {
    api.update.mockResolvedValue(skill())
    const wrapper = await mountPage()

    await button(wrapper, 'Désactiver Scrum').trigger('click')
    await flushPromises()
    expect(api.update).toHaveBeenCalledWith('s4', { active: false })
    expect(wrapper.get('output').text()).toBe(
      '« Scrum » est désactivée : elle n’est plus proposée à la saisie des CV.',
    )

    await button(wrapper, 'Réactiver Cobol').trigger('click')
    await flushPromises()
    expect(api.update).toHaveBeenCalledWith('s5', { active: true })
    expect(wrapper.get('output').text()).toBe('« Cobol » est réactivée.')
  })

  it('fusionne un doublon dans une compétence active, après confirmation', async () => {
    api.merge.mockResolvedValue(skill())
    const wrapper = await mountPage()

    const open = button(wrapper, 'Fusionner React.js')
    await open.trigger('click')
    await flushPromises()
    expect(wrapper.get('#merge-title').text()).toBe('Fusionner « React.js »')
    expect(document.activeElement).toBe(wrapper.get('#merge-title').element)
    const options = wrapper.findAll('#merge-target option').map((option) => option.text())
    // Only the other active skills can receive the duplicate.
    expect(options).toEqual(['Choisir…', 'React', 'Scrum'])

    await wrapper.get('#merge-target').setValue('s1')
    await wrapper.get('.merge form').trigger('submit')
    expect(wrapper.get('dialog').attributes('open')).toBeDefined()
    expect(wrapper.get('dialog').text()).toContain('« React.js » citeront « React »')
    expect(api.merge).not.toHaveBeenCalled()

    await wrapper.get('dialog .btn--destructive').trigger('click')
    await flushPromises()

    expect(api.merge).toHaveBeenCalledWith('s3', 's1')
    expect(wrapper.get('output').text()).toBe('« React.js » est fusionnée dans « React ».')
    expect(wrapper.find('.merge').exists()).toBe(false)
    expect(document.activeElement).toBe(open.element)
  })

  it('abandonner la confirmation ne fusionne rien et rend le focus au bouton Fusionner', async () => {
    const wrapper = await mountPage()

    await button(wrapper, 'Fusionner React.js').trigger('click')
    await flushPromises()
    await wrapper.get('#merge-target').setValue('s1')
    await wrapper.get('.merge form').trigger('submit')
    await wrapper.get('dialog .btn:not(.btn--destructive)').trigger('click')

    expect(api.merge).not.toHaveBeenCalled()
    expect(wrapper.get('dialog').attributes('open')).toBeUndefined()
    expect(document.activeElement).toBe(wrapper.get('.merge .btn--primary').element)
  })

  it('affiche l’erreur du serveur, par exemple un doublon de nom', async () => {
    api.create.mockRejectedValue(
      new ApiError('SKILL_DUPLICATE', 409, 'Cette compétence existe déjà.'),
    )
    const wrapper = await mountPage()

    await wrapper.get('#skill-name').setValue('React')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('output').classes()).toContain('message--error')
    expect(wrapper.get('output').text()).toBe('Cette compétence existe déjà.')
    expect((wrapper.get('#skill-name').element as HTMLInputElement).value).toBe('React')
  })

  it('après une fusion, met le focus sur le formulaire quand la ligne du doublon a disparu', async () => {
    api.merge.mockResolvedValue(skill())
    const wrapper = await mountPage()
    api.list.mockResolvedValue(SKILLS.filter((item) => item.id !== 's3'))

    await button(wrapper, 'Fusionner React.js').trigger('click')
    await flushPromises()
    await wrapper.get('#merge-target').setValue('s1')
    await wrapper.get('.merge form').trigger('submit')
    await wrapper.get('dialog .btn--destructive').trigger('click')
    await flushPromises()

    expect(shownNames(wrapper)).not.toContain('React.js')
    expect(document.activeElement).toBe(wrapper.get('#skill-form-title').element)
  })

  it('n’envoie pas deux fois un ajout pendant que le premier est en cours', async () => {
    api.create.mockReturnValue(new Promise(() => undefined))
    const wrapper = await mountPage()

    await wrapper.get('#skill-name').setValue('Kafka')
    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledOnce()
  })

  it('recharge la liste après un échec, qui a pu changer entre-temps', async () => {
    api.update.mockRejectedValue(new ApiError('SKILL_NOT_FOUND', 404, 'Compétence introuvable.'))
    const wrapper = await mountPage()
    api.list.mockResolvedValue([skill()])

    await button(wrapper, 'Désactiver Scrum').trigger('click')
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('Compétence introuvable.')
    expect(shownNames(wrapper)).toEqual(['React'])
  })
})
