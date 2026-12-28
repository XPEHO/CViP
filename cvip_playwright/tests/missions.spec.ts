import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import type { MockRoutes } from './support/api'
import { inDays, user } from './support/data'

/** Calendar date some days from now. */
const day = (days: number) => inDays(days).slice(0, 10)

/** Mission that is not over. */
const mission = (id: string, consultant: string, values: Record<string, unknown> = {}) => ({
  id,
  consultant_id: consultant,
  project_id: 'j1',
  project_name: 'Refonte du portail',
  client_id: 'cl1',
  client_name: 'Banque Ouest',
  role: 'Product Owner',
  start_on: day(-90),
  planned_end_on: day(30),
  actual_end_on: null,
  status: 'ongoing',
  ...values,
})

/** Mission a consultant added to their CV. */
const declared = {
  id: 'e1',
  consultant_id: 'k1',
  consultant_name: 'Camille Exemple',
  client_id: null,
  client_name: 'Groupe Fictif',
  project_name: null,
  role: 'Testeuse',
  start_on: day(-20),
}

/** API of the screen. */
const ROUTES: MockRoutes = {
  'GET /missions': {
    json: {
      consultants: [
        { id: 'k1', name: 'Camille Exemple', job_title: 'Product Owner' },
        { id: 'k2', name: 'Hugo Fictif', job_title: 'Développeur' },
        { id: 'k3', name: 'Nadia Test', job_title: null },
      ],
      missions: [
        mission('m1', 'k1'),
        mission('m2', 'k1', {
          status: 'upcoming',
          start_on: day(45),
          planned_end_on: null,
          project_name: 'Socle',
        }),
        mission('m3', 'k3', { planned_end_on: null, client_name: 'Énergie Sud' }),
      ],
    },
  },
  'GET /clients/names': { json: [{ id: 'cl1', name: 'Banque Ouest', cv_name: null }] },
  'GET /projects': {
    json: {
      items: [
        { id: 'j1', name: 'Refonte du portail', client_id: 'cl1', client_name: 'Banque Ouest' },
      ],
      total: 1,
    },
  },
  'GET /projects/:id': {
    json: {
      id: 'j1',
      name: 'Refonte du portail',
      client_id: 'cl1',
      client_name: 'Banque Ouest',
      start_on: day(-90),
      end_on: null,
      status: 'ongoing',
      consultants: [],
      consultant_count: 0,
      skills: [],
      description: '',
      cv_label: 'Refonte du portail',
      missions: [],
    },
  },
}

/** Opens the screen as this role. */
const open = (page: Page, role: 'commercial' | 'manager', routes: MockRoutes = {}) =>
  openAs(page, user(role), { ...ROUTES, ...routes }, '/missions')

test.describe('Missions', () => {
  test('montre qui est en mission et jusqu’à quand, par consultant ou par client', async ({
    page,
  }) => {
    await open(page, 'commercial')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Missions')
    await expect(
      page.getByText('1 sans mission. 1 mission se termine dans les 8 semaines.'),
    ).toBeVisible()
    await expect(page.getByRole('rowheader')).toHaveText([
      /Hugo Fictif/,
      /Camille Exemple/,
      /Nadia Test/,
    ])
    await expect(page.getByRole('link', { name: 'Disponible, sans mission' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Couleurs' })).toContainText(
      'Se termine dans les 8 semaines',
    )
    await expect(page.getByRole('link', { name: /se termine bientôt/ })).toHaveCount(1)
    const [viewport, width] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(width).toBeLessThanOrEqual(viewport!)

    await page.getByText('Par client').click()
    await expect(page.getByRole('rowheader')).toHaveCount(3)
    await expect(page.getByRole('rowheader').first()).toContainText('Banque Ouest')
    await page.getByLabel('Prévenir avant la fin').selectOption('4')
    await expect(page.getByText(/0 mission se termine dans les 4 semaines/)).toBeVisible()
  })

  test('garde dans le tableau une mission qui commence après les mois affichés', async ({
    page,
  }) => {
    await open(page, 'commercial', {
      'GET /missions': {
        json: {
          consultants: [{ id: 'k1', name: 'Camille Exemple', job_title: null }],
          missions: [
            mission('m1', 'k1', { status: 'upcoming', start_on: day(400), planned_end_on: null }),
          ],
        },
      },
    })

    const bar = await page.getByRole('link', { name: /Refonte du portail/ }).boundingBox()
    const table = await page.getByRole('table').boundingBox()
    expect(bar!.x + bar!.width).toBeLessThanOrEqual(table!.x + table!.width + 1)
  })

  test('le manager lit les missions sans les modifier', async ({ page }) => {
    await open(page, 'manager')

    await expect(page.getByRole('rowheader')).toHaveCount(3)
    await expect(page.getByRole('button', { name: 'Affecter un consultant' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Refonte du portail/ })).toHaveCount(0)
  })

  test('affecte un consultant à un projet', async ({ page }) => {
    const calls = await open(page, 'commercial', {
      'POST /projects/:id/missions': { status: 201, json: { id: 'j1' } },
    })
    await page.getByRole('button', { name: 'Affecter un consultant' }).click()
    const dialog = page.getByRole('dialog', { name: 'Affecter un consultant' })
    await dialog.getByLabel('Consultant').selectOption({ label: 'Hugo Fictif' })
    await expect(dialog.getByText('Disponible', { exact: true })).toBeVisible()
    await dialog.getByLabel('Projet').selectOption('j1')
    await dialog.getByLabel('Rôle').fill('Développeur')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Refonte du portail')
    await expect(page.getByText('Mission enregistrée')).toBeVisible()
    expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
      consultant_id: 'k2',
      role: 'Développeur',
      occupancy: 100,
    })
  })

  test('crée la mission ajoutée par un consultant, avec son client', async ({ page }) => {
    const calls = await open(page, 'commercial', {
      'GET /missions/declared': { json: [declared] },
      'POST /missions/declared/:id/mission': { status: 201, json: { id: 'j1' } },
    })
    await expect(
      page.getByText('Camille Exemple a ajouté une mission en cours chez Groupe Fictif'),
    ).toBeVisible()
    await page.getByRole('button', { name: /^Créer la mission de Camille/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer la mission' })
    await expect(dialog.getByText(/Ce client sera créé avec ce seul nom/)).toBeVisible()
    await dialog.getByLabel('Nom du projet').fill('Socle')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Créer la mission' }).click()

    await expect(page.getByText('Mission créée et reliée au CV du consultant')).toBeVisible()
    expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
      client_id: null,
      project_id: null,
      project_name: 'Socle',
      role: 'Testeuse',
    })
  })

  test('ignore une mission ajoutée, puis revient sur ce choix', async ({ page }) => {
    let dismissed = false
    await open(page, 'commercial', {
      'GET /missions/declared': () => ({ json: dismissed ? [] : [declared] }),
      'PATCH /missions/declared/:id': ({ body }) => {
        dismissed = (body as { dismissed: boolean }).dismissed
        return { status: 200 }
      },
    })
    await page.getByRole('button', { name: /^Ignorer la mission de Camille/ }).click()

    await expect(page.getByRole('heading', { name: 'À traiter' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(page.getByRole('heading', { name: 'À traiter' })).toBeVisible()
  })
})
