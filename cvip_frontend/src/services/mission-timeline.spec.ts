import { describe, expect, it } from 'vitest'
import type { CurrentMission, MissionOverview } from '@/api/missions/missions.api'
import {
  availabilityOf,
  clientRows,
  consultantRows,
  timelineCounts,
  timelineMonths,
  weeksAfter,
} from './mission-timeline'

const TODAY = '2026-12-16'

/** Mission of a consultant. */
const mission = (id: string, consultant: string, values: Partial<CurrentMission> = {}) => ({
  id,
  consultant_id: consultant,
  project_id: `p-${id}`,
  project_name: 'Portail',
  client_id: 'c1',
  client_name: 'Banque Ouest',
  role: 'Dev',
  start_on: '2026-01-01',
  planned_end_on: null,
  actual_end_on: null,
  status: 'ongoing' as const,
  ...values,
})

const OVERVIEW: MissionOverview = {
  consultants: ['Alex', 'Bilal', 'Chloé', 'Dina'].map((name) => ({
    id: name,
    name,
    job_title: null,
  })),
  missions: [
    mission('m1', 'Alex'),
    mission('m2', 'Bilal', { planned_end_on: '2027-01-31', client_name: 'Assurance Est' }),
    mission('m3', 'Bilal', {
      status: 'upcoming',
      start_on: '2027-02-01',
      planned_end_on: '2027-03-31',
    }),
    mission('m4', 'Dina', { status: 'upcoming', start_on: '2027-01-01' }),
  ],
}

describe('mission-timeline', () => {
  it('commence au mois courant et passe d’une année à l’autre', () => {
    expect(timelineMonths(TODAY)).toEqual({
      years: '2026 à 2027',
      months: ['Déc.', 'Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.'],
    })
    expect(timelineMonths('2027-01-05').years).toBe('2027')
    expect(weeksAfter(TODAY, 8)).toBe('2027-02-10')
  })

  it('met en premier qui est disponible, puis qui l’est le plus tôt', () => {
    const rows = consultantRows(OVERVIEW, TODAY, weeksAfter(TODAY, 8))

    expect(rows.map(({ consultant }) => consultant)).toEqual(['Chloé', 'Dina', 'Bilal', 'Alex'])
    expect(rows[0]?.bars).toEqual([
      expect.objectContaining({ tone: 'free', left: 0, width: 100, projectId: null }),
    ])
    // Free until the first day of the next mission.
    expect(rows[1]?.bars.map(({ tone, left, width }) => [tone, left, width])).toEqual([
      ['free', 0, 12.5],
      ['running', 12.5, 87.5],
    ])
    expect(rows[2]?.bars.map(({ tone, left, width }) => [tone, left, width])).toEqual([
      ['soon', 0, 25],
      ['running', 25, 25],
    ])
    expect(rows[2]?.bars[0]).toMatchObject({
      text: 'Portail, Assurance Est',
      detail: 'du 01/01/2026 au 31/01/2027, se termine bientôt',
      projectId: 'p-m2',
    })
  })

  it('prolonge jusqu’à aujourd’hui une mission dont la fin prévue est dépassée', () => {
    const late = mission('m5', 'Alex', { planned_end_on: '2026-10-31' })
    const [row] = clientRows({ ...OVERVIEW, missions: [late] }, TODAY, TODAY)

    expect(row?.bars[0]?.tone).toBe('soon')
    expect(row?.bars[0]?.width).toBeGreaterThan(5)
    expect(row?.bars[0]?.detail).toContain('fin prévue dépassée')
  })

  it('range par client, avec le consultant dessous', () => {
    const rows = clientRows(OVERVIEW, TODAY, TODAY)

    expect(rows.map(({ client, consultant }) => [client, consultant])).toEqual([
      ['Assurance Est', 'Bilal'],
      ['Banque Ouest', 'Alex'],
      ['Banque Ouest', 'Bilal'],
      ['Banque Ouest', 'Dina'],
    ])
  })

  it('compte qui est sans mission et les fins proches', () => {
    expect(timelineCounts(OVERVIEW, weeksAfter(TODAY, 8))).toEqual({ free: 2, ending: 1 })
    expect(timelineCounts(OVERVIEW, weeksAfter(TODAY, 16)).ending).toBe(2)
  })

  it('dit quand chaque consultant est libre', () => {
    expect(availabilityOf(OVERVIEW, TODAY).map(({ availability }) => availability)).toEqual([
      'En mission, sans date de fin',
      'Libre le 31/03/2027',
      'Disponible',
      'Disponible',
    ])
  })

  it('ne dit pas disponible un consultant dont la mission dépasse sa fin prévue', () => {
    const overview = {
      consultants: [{ id: 'Alex', name: 'Alex', job_title: null }],
      missions: [mission('m1', 'Alex', { planned_end_on: '2026-12-01' })],
    }

    expect(availabilityOf(overview, TODAY)).toEqual([
      { id: 'Alex', name: 'Alex', free: false, availability: 'En mission, fin prévue dépassée' },
    ])
  })
})
