import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { CvContent } from '@/api/cv/cv.api'
import { RouteName } from '@/router/route-name'
import TrainingSummary from './TrainingSummary.vue'

/** Mounts the summary of these entries, on a router that knows the training screen. */
async function mountSummary(
  education: CvContent['education'],
  certifications: CvContent['certifications'],
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p />' } },
      { path: '/mon-cv/formations', name: RouteName.MyTraining, component: { template: '<p />' } },
    ],
  })
  await router.push('/')
  return mount(TrainingSummary, {
    props: { content: { education, certifications }, today: '2026-12-03' },
    global: { plugins: [router] },
  })
}

describe('TrainingSummary', () => {
  it('résume diplômes et certifications, les plus récents d’abord, et signale l’expiration en texte', async () => {
    const wrapper = await mountSummary(
      [{ degree: 'Master fictif', school: 'Université fictive', year: 2014 }],
      [
        {
          title: 'Certification ancienne',
          organization: 'Organisme fictif',
          obtained_on: '2019-05-01',
          expires_on: '2022-05-01',
        },
      ],
    )

    const items = wrapper.findAll('li')
    expect(items.map((item) => item.get('strong').text())).toEqual([
      'Certification ancienne',
      'Master fictif',
    ])
    expect(items[0]!.text()).toContain('Certification · Organisme fictif')
    expect(items[0]!.text()).toContain('Expirée')
    expect(items[0]!.text()).toContain('05/2019')
    expect(items[1]!.text()).toContain('Diplôme · Université fictive')
    expect(items[1]!.text()).not.toContain('Expirée')
  })

  it('renvoie vers l’écran des formations et certifications', async () => {
    const wrapper = await mountSummary([], [])

    expect(wrapper.get('h2').text()).toBe('Études & formations')
    expect(wrapper.text()).toContain('Aucun diplôme ni aucune certification pour l’instant.')
    expect(wrapper.get('a').attributes('href')).toBe('/mon-cv/formations')
    expect(wrapper.get('a').text()).toBe('Gérer les formations et certifications')
  })
})
