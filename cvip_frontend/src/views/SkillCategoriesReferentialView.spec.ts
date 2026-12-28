import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as categoriesApi from '@/api/referentials/skill-categories.api'
import SortableList from '@/components/SortableList.vue'
import SkillCategoriesReferentialView from './SkillCategoriesReferentialView.vue'

vi.mock('@/api/referentials/skill-categories.api')
enableAutoUnmount(afterEach)

const CATEGORIES = [
  { id: 'c1', name: 'Front-end', name_en: 'Front end', skill_count: 2 },
  { id: 'c2', name: 'Outils', name_en: null, skill_count: 0 },
]

/** Mounts the tab in the page, so that its windows and menus work. */
async function mountPage() {
  const wrapper = mount(SkillCategoriesReferentialView, {
    attachTo: document.body,
    global: { stubs: { RouterLink: true } },
  })
  await flushPromises()
  return wrapper
}

/** Names of the actions of the menu of a category. */
async function menuOf(wrapper: Awaited<ReturnType<typeof mountPage>>, name: string) {
  await wrapper.get(`button[aria-label="Actions sur ${name}"]`).trigger('click')
  await flushPromises()
  return wrapper.findAll('[role="menuitem"]')
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(categoriesApi.listSkillCategories).mockResolvedValue(CATEGORIES)
})

describe('SkillCategoriesReferentialView', () => {
  it('ne propose de supprimer qu’une catégorie vide, après confirmation', async () => {
    const wrapper = await mountPage()
    const full = await menuOf(wrapper, 'Front-end')
    expect(full.map((item) => item.text())).toEqual(['Modifier', 'Fusionner avec une autre'])
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Escape' })

    const empty = await menuOf(wrapper, 'Outils')
    await empty.find((item) => item.text() === 'Supprimer')!.trigger('click')
    await flushPromises()
    expect(categoriesApi.removeSkillCategory).not.toHaveBeenCalled()
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()
    expect(categoriesApi.removeSkillCategory).toHaveBeenCalledWith('c2')
  })

  it('enregistre le nouvel ordre', async () => {
    const wrapper = await mountPage()

    wrapper.getComponent(SortableList).vm.$emit('move', 0, 1)
    await flushPromises()

    expect(categoriesApi.orderSkillCategories).toHaveBeenCalledWith(['c2', 'c1'])
  })
})
