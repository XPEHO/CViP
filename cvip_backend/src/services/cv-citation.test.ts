import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { projectCvLabel } from './cv-citation.ts'

const project = {
  name: 'Refonte du parcours',
  clientName: 'Banque Ouest',
  anonymizedLabel: 'Banque régionale',
}

describe('libellé d’un projet sur les CV', () => {
  test('un client citable apparaît sous son nom', () => {
    assert.equal(
      projectCvLabel({ ...project, citationRule: 'citable' }),
      'Banque Ouest — Refonte du parcours',
    )
  })

  test('un client anonymisé apparaît sous son libellé', () => {
    assert.equal(
      projectCvLabel({ ...project, citationRule: 'anonymized' }),
      'Banque régionale — Refonte du parcours',
    )
  })

  test('un client non citable n’apparaît pas, même s’il a un libellé', () => {
    assert.equal(projectCvLabel({ ...project, citationRule: 'not_citable' }), 'Refonte du parcours')
  })
})
