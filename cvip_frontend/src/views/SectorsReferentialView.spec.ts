import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import SectorsReferentialView from './SectorsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<(values: unknown) => Promise<unknown>>(),
  update: vi.fn<(id: string, values: unknown) => Promise<unknown>>(),
  merge: vi.fn<(id: string, target: string) => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/sectors.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/referentials/sectors.api')>()),
  sectorsAdmin: api,
}))
enableAutoUnmount(afterEach)

const ITEMS = [
  {
    id: 'x1',
    name_fr: 'Énergie',
    name_en: 'Energy',
    active: false,
    merged_into_id: null,
    consultant_count: 0,
  },
]

/** Mounts the tab in the page, so that its windows and menus work. */
async function mountPage() {
  const wrapper = mount(SectorsReferentialView, {
    attachTo: document.body,
    global: { stubs: { RouterLink: true } },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.resetAllMocks()
  api.list.mockResolvedValue(ITEMS)
})

describe('SectorsReferentialView', () => {
  it('liste les secteurs avec leur nom anglais et leur état', async () => {
    const wrapper = await mountPage()

    const row = wrapper.get('tbody tr').text()
    expect(row).toContain('Énergie')
    expect(row).toContain('Energy')
    expect(row).toContain('Désactivé')
  })

  it('ajoute un élément depuis la fenêtre', async () => {
    const wrapper = await mountPage()

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Nouveau secteur')!
      .trigger('click')
    await wrapper.get('#sector-name').setValue('Banque')
    await wrapper.get('#sector-name-en').setValue('Banking')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledWith({ name_fr: 'Banque', name_en: 'Banking' })
  })
})
