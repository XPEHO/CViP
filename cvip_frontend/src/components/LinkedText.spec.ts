import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Capability } from '@/api/auth/auth.api'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import LinkedText from './LinkedText.vue'

const stub = { template: '<p>page</p>' }

/** The sentence of a task as a user with these capabilities reads it. */
function mountAs(...capabilities: Capability[]) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'u1',
    email: 'dana@example.com',
    name: null,
    roles: ['commercial'],
    capabilities,
    consultant_id: null,
    must_change_password: false,
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/consultants/:id',
        name: RouteName.ConsultantVersions,
        component: stub,
        meta: { access: 'readAllCvs' },
      },
      {
        path: '/versions/:id',
        name: RouteName.Version,
        component: stub,
        meta: { access: 'readAllCvs' },
      },
      {
        path: '/clients/:id',
        name: RouteName.Client,
        component: stub,
        meta: { access: 'manageClients' },
      },
      {
        path: '/projets/:id',
        name: RouteName.Project,
        component: stub,
        meta: { access: 'manageProjects' },
      },
    ],
  })
  return mount(LinkedText, {
    props: {
      parts: [
        { text: 'Banque Gamma', sheet: 'client', id: 'c1' },
        ', ',
        { text: 'Fidélité', sheet: 'project', id: 'p1' },
        ', « ',
        { text: 'AO', sheet: 'version', id: 'v1' },
        ' » de ',
        { text: 'Camille Exemple', sheet: 'consultant', id: 'camille' },
        '.',
      ],
    },
    global: { plugins: [pinia, router] },
  })
}

/** Names that are links, with their address. */
const links = (wrapper: ReturnType<typeof mountAs>) =>
  wrapper.findAll('a').map((link) => [link.text(), link.attributes('href')])

describe('LinkedText', () => {
  it('fait de chaque nom un lien vers sa fiche', () => {
    const wrapper = mountAs('readAllCvs', 'manageClients', 'manageProjects')

    // `text()` would trim each part of a fragment, and lose the spaces between them.
    expect(wrapper.element.textContent).toBe('Banque Gamma, Fidélité, « AO » de Camille Exemple.')
    expect(links(wrapper)).toEqual([
      ['Banque Gamma', '/clients/c1'],
      ['Fidélité', '/projets/p1'],
      ['AO', '/versions/v1'],
      ['Camille Exemple', '/consultants/camille'],
    ])
  })

  it('ne lie que les fiches qu’on peut ouvrir', () => {
    expect(links(mountAs('readAllCvs'))).toEqual([
      ['AO', '/versions/v1'],
      ['Camille Exemple', '/consultants/camille'],
    ])
    expect(links(mountAs())).toEqual([])
  })
})
