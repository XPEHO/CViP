import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { Certification } from '@/api/referentials/certifications.api'
import CertificationsReferentialView from './CertificationsReferentialView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown>>(),
  create: vi.fn<() => Promise<unknown>>(),
  update: vi.fn<() => Promise<unknown>>(),
  merge: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('@/api/referentials/certifications.api', () => ({ certificationsAdmin: api }))

/** Fictitious certification of the catalogue, active and canonical by default. */
function certification(values: Partial<Certification> = {}): Certification {
  return {
    id: 'c1',
    name: 'AWS Solutions Architect',
    organization: 'AWS',
    active: true,
    merged_into_id: null,
    ...values,
  }
}

const CERTIFICATIONS = [
  certification(),
  certification({ id: 'c2', name: 'AWS SAA', merged_into_id: 'c1', active: false }),
  certification({ id: 'c3', name: 'PSM I', organization: null }),
]

describe('CertificationsReferentialView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.list.mockResolvedValue(CERTIFICATIONS)
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('liste le catalogue avec organisme, synonymes et statut', async () => {
    const wrapper = mount(CertificationsReferentialView)
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('AWS')
    expect(rows[0]!.text()).toContain('AWS SAA')
    expect(rows[0]!.text()).toContain('Active')
    expect(rows[1]!.text()).toContain('Aucun')
  })

  it('ajoute une certification avec son organisme', async () => {
    api.create.mockResolvedValue(certification({ id: 'c9' }))
    const wrapper = mount(CertificationsReferentialView)
    await flushPromises()

    await wrapper.get('#certification-name').setValue('CKA')
    await wrapper.get('#certification-organization').setValue(' CNCF ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledWith({ name: 'CKA', organization: 'CNCF' })
    expect(wrapper.get('output').text()).toBe('« CKA » est ajoutée au référentiel.')
  })

  it('fusionne un doublon après confirmation', async () => {
    api.merge.mockResolvedValue(certification())
    const wrapper = mount(CertificationsReferentialView, { attachTo: document.body })
    await flushPromises()

    await wrapper.get('button[aria-label="Fusionner PSM I"]').trigger('click')
    await wrapper.get('#merge-target').setValue('c1')
    await wrapper.get('.merge form').trigger('submit')
    await wrapper.get('dialog .btn--destructive').trigger('click')
    await flushPromises()

    expect(api.merge).toHaveBeenCalledWith('c3', 'c1')
    expect(wrapper.get('output').text()).toBe(
      '« PSM I » est fusionnée dans « AWS Solutions Architect ».',
    )
  })
})
