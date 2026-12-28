import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, user } from './support/data'

/** Previous experience of the fictional CV. */
const previous = {
  kind: 'previous',
  company: 'Société fictive',
  title: 'Développeuse',
  start_date: '2019-09-01',
  end_date: '2021-08-01',
  description: 'Développement d’écrans.',
  skills: [],
}

/** Body of a save. */
type Saved = {
  content: {
    experiences: {
      kind: string
      company: string
      contract?: string
      end_date: string | null
    }[]
  }
}

/** API of the screen: the master CV with a mission and a previous experience, saved back as sent. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': {
    json: {
      content: { ...cvContent(), experiences: [...cvContent().experiences, previous] },
      updated_at: inDays(-3),
    },
  },
  'PUT /consultants/c1/cv': ({ body }) => ({
    json: { content: (body as { content: unknown }).content, updated_at: inDays(0) },
  }),
  'GET /skills/suggest': { json: [] },
}

/** Opens the screen. */
const open = (page: Page, path = '/mon-cv/parcours') =>
  openAs(page, user('consultant'), ROUTES, path)

test.describe('Parcours', () => {
  test('sépare les missions XPEHO des expériences antérieures', async ({ page }) => {
    await open(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Parcours')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      /Missions XPEHO/,
      /Expériences antérieures/,
    ])
    const [viewport, width] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(width).toBeLessThanOrEqual(viewport!)
  })

  test('indique « Alternance » sur une expérience antérieure et l’enregistre', async ({ page }) => {
    const calls = await open(page)

    await page.getByRole('button', { name: /^Développeuse, Société fictive/ }).click()
    await page.getByLabel('Alternance ou stage (facultatif)').selectOption({ label: 'Alternance' })
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('CV enregistré')).toBeVisible()
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.experiences[1]).toMatchObject({
      contract: 'apprenticeship',
      end_date: '2021-08-01',
    })
  })

  test('ouvre l’expérience demandée par l’adresse', async ({ page }) => {
    await open(page, '/mon-cv/parcours?experience=1')

    await expect(page.getByRole('textbox', { name: 'Entreprise' })).toHaveValue('Société fictive')
  })

  test('supprime une expérience après confirmation', async ({ page }) => {
    const calls = await open(page)

    await page.getByRole('button', { name: /^Développeuse, Société fictive/ }).click()
    await page.getByRole('button', { name: 'Supprimer cette expérience' }).click()
    const dialog = page.getByRole('dialog', { name: 'Supprimer cette expérience ?' })
    await expect(dialog).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: /Supprimer/ }).click()

    await expect(page.getByRole('button', { name: /Société fictive/ })).toHaveCount(0)
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.experiences.map((e) => e.company)).toEqual(['Client A'])
  })

  /** Mission entered by a commercial, and the same one added by the consultant. */
  const linked = {
    ...cvContent().experiences[0]!,
    company: '',
    title: 'Product Owner',
    start_date: '2026-02-01',
    end_date: null,
    description: '',
    mission: {
      id: 'm1',
      linked: true,
      client_id: 'cl1',
      client_name: 'Banque Ouest',
      project_name: 'Portail',
      team_context: null,
      owner_name: 'Sophie Exemple',
      kept_apart_from: [],
      twin_id: null,
    },
  }
  const own = {
    ...linked,
    title: 'Cheffe de produit',
    description: 'Cadrage du portail.',
    mission: { ...linked.mission, id: 'e1', linked: false, owner_name: null, twin_id: 'm1' },
  }
  /** Opens the screen on these missions, with one still to start. */
  const openMissions = (page: Page, experiences: unknown[]) =>
    openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv': {
          json: {
            content: { ...cvContent(), experiences },
            upcoming_missions: [
              {
                client_name: 'Énergie Sud',
                project_name: 'Compteurs',
                role: 'Testeuse',
                start_on: '2030-01-07',
              },
            ],
            updated_at: inDays(-3),
          },
        },
        'GET /clients/names': {
          json: [{ id: 'cl1', name: 'Banque Ouest', cv_name: null }],
        },
      },
      '/mon-cv/parcours',
    )

  test('décrit une mission du commercial, dont le reste ne se modifie pas', async ({ page }) => {
    const calls = await openMissions(page, [linked])

    await expect(page.getByText(/À venir : Testeuse, Énergie Sud/)).toBeVisible()
    await page.getByRole('button', { name: /^Product Owner, Banque Ouest/ }).click()
    await expect(page.getByText(/demandez à Sophie Exemple pour les corriger/)).toBeVisible()
    await expect(page.getByText(/ce client n’est pas nommé/)).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Poste' })).toHaveCount(0)
    await page.getByLabel('Contexte de l’équipe (facultatif)').fill('Équipe de 8 personnes')
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('CV enregistré')).toBeVisible()
    expect(calls.findLast((call) => call.method === 'PUT')?.body).toMatchObject({
      content: {
        experiences: [{ mission: { id: 'm1', team_context: 'Équipe de 8 personnes' } }],
      },
    })
  })

  test('ajoute une mission absente en cours', async ({ page }) => {
    const calls = await openMissions(page, [linked])

    await page.getByRole('button', { name: 'Ajouter une mission absente' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une mission absente' })
    await dialog.getByLabel('Client').selectOption({ label: 'Banque Ouest' })
    await expect(dialog.getByText(/Vous avez déjà une mission chez Banque Ouest/)).toBeVisible()
    await dialog.getByLabel('Poste').fill('Testeuse')
    await dialog.getByLabel('Début, mois').selectOption({ label: 'mars' })
    await dialog.getByLabel('Début, année').fill('2026')
    await dialog.getByLabel('J’y travaille toujours').check()
    await expect(dialog.getByText(/Votre commercial sera prévenu/)).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Ajouter la mission' }).click()

    await expect(page.getByText('Mission ajoutée à votre CV')).toBeVisible()
    await expect(
      page.getByRole('button', { name: /^Testeuse, Banque Ouest.*Ajoutée par vous/ }),
    ).toHaveAttribute('aria-expanded', 'true')
    expect(calls.findLast((call) => call.method === 'PUT')?.body).toMatchObject({
      content: {
        experiences: [
          { title: 'Testeuse', end_date: null, mission: { client_id: 'cl1', linked: false } },
          { title: 'Product Owner' },
        ],
      },
    })
  })

  test('réunit deux fois la même mission, ou garde les deux', async ({ page }) => {
    const calls = await openMissions(page, [linked, own])

    await page.getByRole('button', { name: /^Product Owner, Banque Ouest/ }).click()
    await expect(page.getByText('Cette mission semble figurer deux fois.')).toBeVisible()
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Réunir' }).click()
    const dialog = page.getByRole('dialog', { name: 'Réunir les deux missions ?' })
    await expect(dialog.getByText(/Product Owner, « Portail », 02\/2026/)).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Réunir' }).click()

    await expect(page.getByText('Missions réunies')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Cheffe de produit/ })).toHaveCount(0)
    expect(calls.findLast((call) => call.method === 'PUT')?.body).toMatchObject({
      content: { experiences: [{ title: 'Product Owner', description: 'Cadrage du portail.' }] },
    })

    await page.locator('.toast').getByRole('button', { name: 'Annuler' }).click()
    await expect(page.getByRole('button', { name: /^Cheffe de produit/ })).toBeVisible()
    await page.getByRole('button', { name: 'Garder les deux' }).click()
    await expect(page.getByText('Les deux missions restent sur votre CV')).toBeVisible()
    await expect(page.getByText('Cette mission semble figurer deux fois.')).toHaveCount(0)
  })

  test('mène au parcours depuis l’adresse des anciennes pages', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mes-missions/m1')

    await expect(page).toHaveURL(/\/mon-cv\/parcours$/)
  })
})
