import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { CvSkill } from '@/api/cv/cv.api'
import type { VersionDraft } from '@/services/version-draft'
import VersionSkills from './VersionSkills.vue'

/** Skill of a category, shown unless said otherwise. */
const skill = (name: string, category: string | null, hidden = false): CvSkill => ({
  name,
  category,
  level: null,
  years: null,
  hidden,
})

/** Editor of these skills, with these categories at the top of the CV. */
function mountSkills(skills: CvSkill[], tiles: string[] = []) {
  const draft = {
    content: { skills },
    layout: { order: [], hidden: [], featured_categories: tiles, anonymized: false },
    settled: [],
  } as unknown as VersionDraft
  const wrapper = mount(VersionSkills, { props: { draft } })
  /** Checkbox « En haut du CV » of a category. */
  const tile = (category: string) =>
    wrapper.get<HTMLInputElement>(`input[aria-label="En haut du CV, ${category}"]`)
  /** Draft after the last change. */
  const changed = () => wrapper.emitted<[VersionDraft, string?]>('change')!.at(-1)!
  return { wrapper, tile, changed }
}

describe('VersionSkills', () => {
  it('limite à trois les catégories en haut du CV et dit pourquoi une autre n’y va pas', async () => {
    const { wrapper, tile, changed } = mountSkills(
      [
        skill('Vue', 'Web'),
        skill('Node', 'Serveur'),
        skill('Docker', 'DevOps'),
        skill('Kafka', 'Data'),
        skill('Cobol', 'Ancien', true),
        skill('Écoute', null),
      ],
      ['Web', 'Serveur', 'DevOps'],
    )

    expect(tile('Data').element.disabled).toBe(true)
    expect(tile('Web').element.disabled).toBe(false)
    expect(wrapper.text()).toContain('Absente du CV')
    expect(wrapper.text()).toContain('Jamais en haut du CV')

    await tile('Web').setValue(false)
    expect(changed()[0].layout.featured_categories).toEqual(['Serveur', 'DevOps'])
  })

  it('distingue ce qui figure en haut du CV : trois compétences par catégorie', () => {
    const { wrapper } = mountSkills(
      ['A', 'B', 'C', 'D'].map((name) => skill(name, 'Web')),
      ['Web'],
    )
    expect(wrapper.findAll('.chip--top').map((chip) => chip.text())).toEqual(['A', 'B', 'C'])
  })

  it('range les compétences masquées à part et les réaffiche d’un clic', async () => {
    const { wrapper, changed } = mountSkills([skill('Vue', 'Web'), skill('Angular', 'Web', true)])

    expect(wrapper.get('ul[aria-label="Web, masquées"]').text()).toBe('Angular')
    await wrapper.get('button[aria-label="Angular, afficher"]').trigger('click')

    const [draft, message] = changed()
    expect(draft.content.skills.some(({ hidden }) => hidden)).toBe(false)
    expect(message).toBe('Angular affichée')
  })

  it('le dit quand le CV maître n’a aucune compétence', () => {
    expect(mountSkills([]).wrapper.text()).toBe('Le CV maître n’a aucune compétence.')
  })
})
