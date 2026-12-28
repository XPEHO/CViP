import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { CvExperience } from 'cvip_cv_render/document'
import { arrangeEntries, findTwin } from './cv-missions.ts'
import type { CvEntry, MissionTrace } from './cv-missions.ts'

/** Entry of a career named by its title. */
const entry = (
  title: string,
  position: number | null,
  startDate: string,
  endDate: string | null = null,
  kind: CvExperience['kind'] = 'mission',
): CvEntry => ({
  position,
  mission: null,
  experience: { kind, title, company: '', startDate, endDate, description: '', skills: [] },
})

describe('place des missions', () => {
  test('l’ordre choisi est gardé et une mission sans place se range par date dans sa rubrique', () => {
    const arranged = arrangeEntries([
      entry('nouvelle', null, '2021-01-01', '2021-06-30'),
      entry('avant XPEHO', 0, '2015-01-01', '2016-01-01', 'previous'),
      entry('ancienne', 2, '2020-01-01', '2020-06-30'),
      entry('en cours', 1, '2019-01-01'),
      entry('dernière', null, '2018-01-01', '2018-06-30'),
    ])
    assert.deepEqual(
      arranged.map(({ experience }) => experience.title),
      ['avant XPEHO', 'en cours', 'nouvelle', 'ancienne', 'dernière'],
    )
  })
})

describe('mission présente deux fois', () => {
  const linked: MissionTrace = {
    id: 'm1',
    clientId: 'c1',
    clientNames: ['Banque Ouest', 'Banque régionale'],
    startDate: '2025-02-01',
    endDate: '2025-06-30',
  }
  /** Twin of a mission typed for the client `c1` from January to March, but for these values. */
  const twin = (values: Partial<MissionTrace> & { keptApartFrom?: string[] }) =>
    findTwin(
      {
        id: 'e1',
        clientId: 'c1',
        clientNames: ['Banque Ouest'],
        startDate: '2025-01-01',
        endDate: '2025-03-31',
        keptApartFrom: [],
        ...values,
      },
      [linked],
    )

  test('même client et périodes qui se recoupent', () => {
    assert.equal(twin({}), 'm1')
    assert.equal(twin({ endDate: null }), 'm1')
    assert.equal(twin({ endDate: '2025-01-31' }), null)
    assert.equal(twin({ startDate: '2025-07-01', endDate: null }), null)
    assert.equal(twin({ clientId: 'c2' }), null)
  })

  test('un client écrit librement se reconnaît à son nom ou à son libellé', () => {
    assert.equal(twin({ clientId: null, clientNames: [' banque OUEST'] }), 'm1')
    assert.equal(twin({ clientId: null, clientNames: ['Banque régionale'] }), 'm1')
    assert.equal(twin({ clientId: null, clientNames: ['Bânque regionale'] }), 'm1')
    assert.equal(twin({ clientId: null, clientNames: ['Banque'] }), null)
  })

  test('les deux missions dites différentes ne se signalent plus', () => {
    assert.equal(twin({ keptApartFrom: ['m1'] }), null)
    assert.equal(twin({ keptApartFrom: ['m2'] }), 'm1')
  })
})
