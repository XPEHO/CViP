import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import CertificationsReferentialView from './CertificationsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<(values: unknown) => Promise<unknown>>(),
  update: vi.fn<(id: string, values: unknown) => Promise<unknown>>(),
  merge: vi.fn<(id: string, target: string) => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/certifications.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/referentials/certifications.api')>()),
  certificationsAdmin: api,
}))
enableAutoUnmount(afterEach)

const ITEMS = [
  {
    id: 'c1',
    name: 'PSM I',
    organization: 'Scrum.org',
    active: true,
    merged_into_id: null,
    consultant_count: 1,
  },
]

/** Mounts the tab in the page, so that its windows and menus work. */
async function mountPage() {
  const wrapper = mount(CertificationsReferentialView, {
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

describe('CertificationsReferentialView', () => {
  it('liste le catalogue avec l’organisme et l’usage', async () => {
    const wrapper = await mountPage()

    const row = wrapper.get('tbody tr').text()
    expect(row).toContain('PSM I')
    expect(row).toContain('Scrum.org')
    expect(row).toContain('1 consultant')
    expect(row).toContain('Active')
  })

  it('ajoute un élément depuis la fenêtre', async () => {
    const wrapper = await mountPage()

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Nouvelle certification')!
      .trigger('click')
    await wrapper.get('#certification-name').setValue('AWS SAA')
    await wrapper.get('#certification-organization').setValue('')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledWith({ name: 'AWS SAA', organization: null })
  })
})
