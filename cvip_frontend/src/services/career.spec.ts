import { describe, expect, it } from 'vitest'
import type { CvExperience, CvMission } from '@/api/cv/cv.api'
import {
  experienceName,
  isBlank,
  isIncomplete,
  isSortedByDate,
  keepApart,
  keepKeys,
  missionPairs,
  moveWithinKind,
  newExperience,
  reunite,
  sortByDate,
  storedOpen,
  withExperience,
} from './career'

/** Experience of the tests. */
const experience = (company: string, values: Partial<CvExperience> = {}): CvExperience => ({
  ...newExperience('mission'),
  company,
  title: 'Poste',
  start_date: '2020-01-01',
  description: 'Fait.',
  ...values,
})

const companies = (experiences: CvExperience[]) => experiences.map(({ company }) => company)

describe('career', () => {
  const list = [
    experience('A', { start_date: '2023-01-01' }),
    experience('X', { kind: 'previous', end_date: '2018-01-01', start_date: '2017-01-01' }),
    experience('B', { start_date: '2021-01-01', end_date: '2022-12-01' }),
    experience('Y', { kind: 'previous', end_date: '2019-01-01', start_date: '2018-06-01' }),
  ]

  it('déplace une expérience parmi celles de sa rubrique, les autres gardant leur place', () => {
    expect(companies(moveWithinKind(list, 'previous', 1, 0))).toEqual(['A', 'Y', 'B', 'X'])
  })

  it('remet par date : la mission en cours d’abord, puis le début le plus récent', () => {
    const shuffled = [list[2]!, list[1]!, list[0]!, list[3]!]

    expect(isSortedByDate(shuffled)).toBe(false)
    expect(companies(sortByDate(shuffled))).toEqual(['A', 'Y', 'B', 'X'])
    expect(isSortedByDate(sortByDate(shuffled))).toBe(true)
  })

  it('signale une expérience sans texte, ou antérieure sans date de fin', () => {
    expect(isIncomplete(experience('A'))).toBe(false)
    expect(isIncomplete(experience('A', { description: ' ' }))).toBe(true)
    expect(isIncomplete(experience('A', { kind: 'previous' }))).toBe(true)
  })

  it('ne tient pour vide qu’une expérience où rien n’est saisi', () => {
    expect(isBlank(newExperience('previous'))).toBe(true)
    expect(isBlank({ ...newExperience('previous'), title: 'Stagiaire' })).toBe(false)
  })

  it('reconnaît une expérience antérieure déjà enregistrée sans date de fin', () => {
    const old = experience('X', { kind: 'previous' })
    const known = (values: Partial<CvExperience>) => {
      const typed = { ...old, ...values }
      return storedOpen([typed], [old]).has(typed)
    }

    expect(known({})).toBe(true)
    // Its job, its employer or its start corrected, it is still the one stored.
    expect(known({ title: 'Autre' })).toBe(true)
    expect(known({ company: 'Z' })).toBe(true)
    expect(known({ start_date: '2019-01-01' })).toBe(true)
    expect(known({ company: 'Z', title: 'Autre' })).toBe(false)
    expect(known({ end_date: '2021-01-01' })).toBe(false)
  })

  it('ne prend pas un second passage au même poste pour l’expérience enregistrée', () => {
    const old = experience('X', { kind: 'previous' })
    const again = { ...old, start_date: '2023-01-01' }
    const same = { ...old }

    const known = storedOpen([again, same], [old])

    expect(known.has(same)).toBe(true)
    expect(known.has(again)).toBe(false)
  })

  it('garde l’identité d’une expérience modifiée, déplacée ou relue du serveur', () => {
    let count = 0
    const next = () => `k${++count}`
    const first = keepKeys([], [list[0]!, list[2]!], next)

    const moved = keepKeys(first, [list[2]!, list[0]!], next)
    const typed = keepKeys(moved, [{ ...list[2]!, company: 'B2' }, list[0]!], next)
    const reread = keepKeys(typed, structuredClone(typed.map((k) => k.experience)), next)
    const added = keepKeys(
      reread,
      [newExperience('mission'), ...reread.map((k) => k.experience)],
      next,
    )

    expect(moved.map((k) => k.key)).toEqual(['k2', 'k1'])
    expect(typed.map((k) => k.key)).toEqual(['k2', 'k1'])
    expect(reread.map((k) => k.key)).toEqual(['k2', 'k1'])
    expect(added.map((k) => k.key)).toEqual(['k3', 'k2', 'k1'])
  })

  it('range une mission ajoutée à sa place par date, dans sa rubrique', () => {
    const added = experience('N', { start_date: '2022-01-01', end_date: '2022-02-01' })
    const oldest = experience('O', { start_date: '2010-01-01', end_date: '2011-01-01' })

    expect(companies(withExperience(list, added))).toEqual(['A', 'X', 'N', 'B', 'Y'])
    expect(companies(withExperience(list, oldest))).toEqual(['A', 'X', 'B', 'Y', 'O'])
  })

  describe('mission présente deux fois', () => {
    /** Mission of an experience, with these values. */
    const mission = (values: Partial<CvMission>): CvMission => ({
      id: 'm1',
      linked: true,
      client_id: 'c1',
      client_name: 'Banque Ouest',
      project_name: 'Portail',
      team_context: null,
      owner_name: 'Victor Exemple',
      kept_apart_from: [],
      twin_id: null,
      ...values,
    })
    const linked = experience('', { description: ' ', mission: mission({}) })
    const own = experience('', {
      description: 'Mon texte.',
      skills: ['Vue.js'],
      mission: mission({ id: 'e1', linked: false, team_context: 'Trois', twin_id: 'm1' }),
    })
    const both = [linked, list[1]!, own]

    it('nomme la mission par son vrai client, que le CV ne montre pas toujours', () => {
      expect(experienceName(linked)).toBe('Poste, Banque Ouest')
    })

    it('réunit : la mission du commercial garde les textes du consultant', () => {
      const [pair] = missionPairs(both)
      const [kept, other, ...rest] = reunite(both, pair!)

      expect(rest).toEqual([])
      expect(other).toBe(list[1])
      expect(kept).toMatchObject({ description: 'Mon texte.', skills: ['Vue.js'] })
      expect(kept?.mission).toMatchObject({ id: 'm1', linked: true, team_context: 'Trois' })
    })

    it('réunit sans rien perdre quand les deux missions sont décrites', () => {
      const written = { ...linked, description: 'Déjà écrit.', skills: ['Scrum'] }
      const [kept] = reunite([written, own], { linked: written, own })

      expect(kept).toMatchObject({
        description: 'Déjà écrit.\n\nMon texte.',
        skills: ['Scrum', 'Vue.js'],
      })
    })

    it('garde les deux : elles ne se signalent plus', () => {
      const [pair] = missionPairs(both)
      const kept = keepApart(both, pair!)

      expect(kept).toHaveLength(3)
      expect(kept[2]?.mission?.kept_apart_from).toEqual(['m1'])
      expect(missionPairs(kept)).toEqual([])
    })
  })
})
