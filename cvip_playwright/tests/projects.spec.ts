import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import type { MockContext, MockRoutes } from './support/api'
import { user } from './support/data'

/** Mission of a fictitious consultant. */
const mission = (values: Record<string, unknown> = {}) => ({
  id: 'm1',
  project_id: 'j1',
  consultant_id: 'k1',
  consultant_name: 'Camille Exemple',
  consultant_job_title: 'Développeuse',
  role: 'Tech lead',
  occupancy: 80,
  start_on: '2026-02-01',
  planned_end_on: '2026-06-30',
  actual_end_on: null,
  status: 'ongoing',
  team_context: null,
  achievements: '',
  skills: [],
  described: false,
  ...values,
})

/** Row of the list, as the API sends it. */
const row = (values: Record<string, unknown> = {}) => ({
  id: 'j1',
  name: 'Refonte du portail',
  client_id: 'c1',
  client_name: 'Banque Ouest',
  start_on: '2026-02-01',
  end_on: null,
  status: 'ongoing',
  consultant_count: 1,
  consultants: [{ id: 'k1', name: 'Camille Exemple' }],
  skills: ['Vue.js', 'Node.js', 'PostgreSQL', 'Kafka'],
  ...values,
})

/** Fictitious project sheet with one mission. */
const sheet = (values: Record<string, unknown> = {}) => ({
  ...row(),
  description: 'Portail des clients :\n\n- comptes\n- **crédit** en ligne',
  cv_label: 'Banque régionale — Refonte du portail',
  sector_name: 'Banque et assurance',
  owner_name: 'Sophie Exemple',
  created_at: '2026-01-01T00:00:00Z',
  missions: [mission()],
  ...values,
})

/** Routes of the list and of its form. */
const LIST: MockRoutes = {
  'GET /projects': { json: { items: [row()], total: 1 } },
  'GET /projects/skills': { json: [{ id: 's1', name: 'Vue.js' }] },
  'GET /clients': { json: { items: [{ id: 'c1', name: 'Banque Ouest' }], total: 1 } },
  'GET /skills/suggest': {
    json: [{ id: 's1', name: 'Vue.js', kind: 'technical', category: null }],
  },
}

/** Fails when the page is wider than the screen. */
async function expectNoOverflow(page: Parameters<typeof openAs>[0]): Promise<void> {
  const [viewport, content] = await page.evaluate<number[]>(
    '[innerWidth, document.documentElement.scrollWidth]',
  )
  expect(content).toBeLessThanOrEqual(viewport!)
}

/** Chooses an action in the menu of the mission. */
async function choose(page: Parameters<typeof openAs>[0], action: string): Promise<void> {
  await page.getByRole('button', { name: 'Actions sur Camille Exemple' }).click()
  await page.getByRole('menuitem', { name: action }).click()
}

test.describe('liste des projets', () => {
  test('liste les projets et envoie les filtres au serveur', async ({ page }) => {
    const queries: string[] = []
    await openAs(
      page,
      user('commercial'),
      {
        ...LIST,
        'GET /projects': ({ query }: MockContext) => {
          queries.push(query.toString())
          return { json: { items: [row()], total: 1 } }
        },
      },
      '/projets',
    )
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clients et projets')
    const line = page.getByRole('row').nth(1)
    await expect(line).toContainText('Banque Ouest')
    await expect(line).toContainText('01/02/2026 – sans date de fin')
    await expect(line).toContainText('En cours')

    await page.getByLabel('État').selectOption('En cours')
    await page.getByLabel('Technologie').selectOption('Vue.js')
    await page.getByLabel('Mes projets uniquement').check()
    await expect.poll(() => queries.at(-1)).toBe('skill_id=s1&status=ongoing&mine=true')
  })

  test('crée un projet dans une fenêtre puis ouvre sa fiche', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...LIST,
        'POST /projects': { status: 201, json: sheet({ missions: [] }) },
        'GET /projects/:id': { json: sheet({ missions: [] }) },
      },
      '/projets',
    )
    await page.getByRole('button', { name: 'Nouveau projet' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau projet' })
    await dialog.getByLabel('Nom du projet').fill('Refonte du portail')
    await dialog.getByLabel('Client', { exact: true }).selectOption('Banque Ouest')
    await dialog.getByLabel('Début').fill('2026-02-01')
    await dialog.getByLabel('Technologies (facultatif)', { exact: true }).fill('vu')
    await dialog.getByRole('option', { name: 'Vue.js' }).click()
    await dialog.getByRole('button', { name: 'Ajouter la compétence' }).click()
    await expect(dialog.getByRole('button', { name: 'Retirer Vue.js' })).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Créer le projet' }).click()

    await expect(page).toHaveURL('/projets/j1')
    await expect(page.getByText('Personne sur ce projet.')).toBeVisible()
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      client_id: 'c1',
      name: 'Refonte du portail',
      description: '',
      start_on: '2026-02-01',
      end_on: null,
      skills: ['Vue.js'],
    })
  })

  test('renvoie à l’accueil un rôle qui ne gère pas les projets', async ({ page }) => {
    await openAs(page, user('manager'), { 'GET /consultants': { json: [] } }, '/projets')
    await expect(page).toHaveURL('/consultants')
  })
})

test.describe('fiche projet', () => {
  test('affecte un consultant puis termine sa mission', async ({ page }) => {
    let current = sheet({ missions: [] as unknown[] })
    const calls = await openAs(
      page,
      user('commercial'),
      {
        'GET /projects/:id': () => ({ json: current }),
        'GET /consultants': {
          json: [{ id: 'k1', first_name: 'Camille', last_name: 'Exemple', skills: [] }],
        },
        'POST /projects/:id/missions': () => {
          current = sheet()
          return { status: 201, json: current }
        },
        'PATCH /missions/:id': () => {
          current = sheet({ missions: [mission({ status: 'ended', actual_end_on: '2026-05-31' })] })
          return { json: current }
        },
      },
      '/projets/j1',
    )
    await expect(page.getByText('Sur les CV : Banque régionale — Refonte du portail')).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'crédit en ligne' })).toBeVisible()
    await page.getByRole('button', { name: 'Affecter un consultant' }).click()
    await page.getByLabel('Consultant', { exact: true }).selectOption('Camille Exemple')
    await page.getByLabel('Rôle').fill('Tech lead')
    await page.getByLabel('Occupation en %').fill('80')
    await page.getByLabel('Fin prévue (facultatif)').fill('2026-06-30')
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Mission enregistrée')).toBeVisible()
    const line = page.getByRole('row').nth(1)
    await expect(line).toContainText('80 %')
    await expect(line).toContainText('02/2026 à 06/2026')
    await expect(line).toContainText('À compléter')
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      consultant_id: 'k1',
      role: 'Tech lead',
      occupancy: 80,
      start_on: '2026-02-01',
      planned_end_on: '2026-06-30',
      actual_end_on: null,
    })

    await choose(page, 'Terminer la mission')
    await page.getByLabel('Fin réelle').fill('2026-05-31')
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Terminer', exact: true }).click()
    await expect(line).toContainText('02/2026 à 05/2026')
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      actual_end_on: '2026-05-31',
    })
  })

  test('retire un consultant après confirmation', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        'GET /projects/:id': { json: sheet() },
        'DELETE /missions/:id': { json: sheet({ missions: [] }) },
      },
      '/projets/j1',
    )
    await choose(page, 'Retirer du projet')
    const dialog = page.getByRole('dialog', { name: 'Retirer du projet ?' })
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Retirer du projet' }).click()
    await expect(page.getByText('Personne sur ce projet.')).toBeVisible()
  })

  test('supprime un projet sans mission après confirmation', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...LIST,
        'GET /projects/:id': { json: sheet({ missions: [] }) },
        'DELETE /projects/:id': { status: 204 },
      },
      '/projets/j1',
    )
    await page.getByRole('button', { name: 'Supprimer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Supprimer ce projet ?' })
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Supprimer le projet' }).click()
    await expect(page).toHaveURL('/projets')
  })

  test('tient dans un écran de 320 px de large, fenêtre ouverte', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(
      page,
      user('commercial'),
      { 'GET /projects/:id': { json: sheet() } },
      '/projets/j1',
    )
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Refonte du portail')
    await expectNoOverflow(page)
    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await expect(page.getByLabel('Nom du projet')).toBeVisible()
    await expectNoOverflow(page)
  })
})

test.describe('missions du consultant', () => {
  /** Mission as its consultant sees it. */
  const own = (values: Record<string, unknown> = {}) =>
    mission({
      project_name: 'Refonte du portail',
      project_description: 'Portail des clients.',
      project_skills: ['Vue.js'],
      client_name: 'Banque Ouest',
      sector_name: 'Banque et assurance',
      owner_name: 'Sophie Exemple',
      created_by_name: 'Sophie Exemple',
      created_at: '2026-01-15T10:00:00Z',
      ...values,
    })

  test('ouvre une mission à compléter et enregistre la contribution', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      {
        'GET /missions/mine': { json: [own()] },
        'GET /missions/:id': { json: own() },
        'GET /skills/suggest': { json: [] },
        'PATCH /missions/:id/contribution': ({ body }) => ({
          json: own({ ...(body as object), described: true }),
        }),
      },
      '/mes-missions',
    )
    await expect(page.getByText('1 mission, dont 1 à compléter')).toBeVisible()
    await expectNoA11yViolations(page)
    await page.getByRole('link', { name: 'Refonte du portail' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Refonte du portail')
    await expect(page.getByRole('region', { name: 'La mission' })).toContainText('80 %')
    await page.getByLabel('Contexte de l’équipe (facultatif)').fill('Équipe de 8 personnes')
    await page.getByLabel('Mes réalisations').fill('Conception de l’API')
    await page.getByLabel('Compétences mobilisées').fill('Node.js')
    await page.getByLabel('Compétences mobilisées').press('Enter')
    await expect(page.getByRole('button', { name: 'Retirer Node.js' })).toBeVisible()
    await page.getByRole('button', { name: 'Enregistrer ma contribution' }).click()

    await expect(page.getByRole('status')).toHaveText('Mission enregistrée.')
    await expect(page.getByText('Complète')).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      team_context: 'Équipe de 8 personnes',
      achievements: 'Conception de l’API',
      skills: ['Node.js'],
    })
  })

  test('tient dans un écran de 320 px de large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(
      page,
      user('consultant'),
      { 'GET /missions/:id': { json: own({ skills: ['Node.js'] }) } },
      '/mes-missions/m1',
    )
    await expect(page.getByLabel('Mes réalisations')).toBeVisible()
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })
})
