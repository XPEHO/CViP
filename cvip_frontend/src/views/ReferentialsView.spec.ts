import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { RouteName } from '@/router/route-name'
import ReferentialsView from './ReferentialsView.vue'

/** Mounts the page on a router holding its four tabs, opened on the levels. */
async function mountPage() {
  const tab = (name: RouteName, path: string) => ({
    path,
    name,
    component: { template: `<p>${path}</p>` },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/referentiels',
        component: ReferentialsView,
        children: [
          tab(RouteName.SkillsReferential, 'competences'),
          tab(RouteName.SkillLevelsReferential, 'niveaux'),
          tab(RouteName.CertificationsReferential, 'certifications'),
          tab(RouteName.SectorsReferential, 'secteurs'),
        ],
      },
    ],
  })
  await router.push('/referentiels/niveaux')
  await router.isReady()
  return mount({ template: '<RouterView />' }, { global: { plugins: [router] } })
}

describe('ReferentialsView', () => {
  it('propose un onglet par référentiel et marque celui qui est ouvert', async () => {
    const wrapper = await mountPage()

    expect(wrapper.get('h1').text()).toBe('Référentiels')
    const tabs = wrapper.get('nav[aria-label="Référentiels"]').findAll('a')
    expect(tabs.map((tab) => tab.text())).toEqual([
      'Compétences',
      'Niveaux',
      'Certifications',
      'Secteurs',
    ])
    expect(tabs[1]!.attributes('aria-current')).toBe('page')
    expect(tabs[0]!.attributes('aria-current')).toBeUndefined()
    expect(wrapper.text()).toContain('niveaux')
  })
})
