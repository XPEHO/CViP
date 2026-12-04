import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { TrainingRow } from '@/services/training'
import TrainingTable from './TrainingTable.vue'

/** Certification row expiring on the given date. */
const certification = (index: number, expiresOn: string | null): TrainingRow => ({
  ref: { kind: 'certification', index },
  title: `Certification ${index}`,
  subtitle: 'Certification · Organisme fictif',
  obtained: '01/2020',
  expiresOn,
  sortKey: '2020-01-01',
})

const ROWS: TrainingRow[] = [
  certification(0, '2022-05-01'),
  certification(1, '2027-01-15'),
  certification(2, '2030-06-30'),
  certification(3, null),
  {
    ref: { kind: 'degree', index: 0 },
    title: 'Master fictif',
    subtitle: 'Diplôme',
    obtained: '2014',
    expiresOn: null,
    sortKey: '2014',
  },
]

/** Mounts the table on the rows, today being 3 December 2026. */
const mountTable = () => mount(TrainingTable, { props: { rows: ROWS, today: '2026-12-03' } })

describe('TrainingTable', () => {
  it('donne pour chaque entrée son intitulé, son origine, son type et sa date d’obtention', () => {
    const cells = mountTable().findAll('tbody tr')[0]!.findAll('td')

    expect(cells[0]!.get('strong').text()).toBe('Certification 0')
    expect(cells[0]!.get('.entry-detail').text()).toBe('Certification · Organisme fictif')
    expect(cells[1]!.text()).toBe('01/2020')
  })

  it('écrit la validité en toutes lettres : expirée, bientôt expirée, date, sans fin', () => {
    const validity = mountTable()
      .findAll('tbody tr')
      .map((row) => row.findAll('td')[2]!.text())

    expect(validity).toEqual([
      'Expirée le 01/05/2022',
      'Expire bientôt le 15/01/2027',
      'Expire le 30/06/2030',
      'Sans expiration',
      '—',
    ])
  })

  it('demande la modification ou le retrait d’une entrée, boutons nommés par l’entrée', async () => {
    const wrapper = mountTable()

    await wrapper.get('button[aria-label="Modifier « Master fictif »"]').trigger('click')
    await wrapper.get('button[aria-label="Retirer « Certification 1 »"]').trigger('click')

    expect(wrapper.emitted('edit')).toEqual([[{ kind: 'degree', index: 0 }]])
    expect(wrapper.emitted('remove')).toEqual([[{ kind: 'certification', index: 1 }]])
  })
})
