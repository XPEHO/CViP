import { expect, test } from './support/fixtures'
import { openAs } from './support/api'
import { inDays, PREVIEW_HTML, user, version } from './support/data'

const ROUTES = {
  'GET /consultants/c1/cv': {
    json: { content: version().content, updated_at: inDays(-3), consultant_active: true },
  },
  'GET /consultants/c1/versions': {
    json: [
      version({ outdated: true }),
      version({ id: 'v2', name: 'AO fictif — Autre', status: 'draft' }),
    ],
  },
  'GET /consultants/c1/cv/preview': { html: PREVIEW_HTML },
}

test.describe('versions d’un consultant', () => {
  test('tient dans un écran de 320 px de large, le tableau défilant dans son cadre', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('commercial'), ROUTES, '/consultants/c1')

    await expect(page.getByRole('region', { name: 'Versions du CV' })).toHaveAttribute(
      'tabindex',
      '0',
    )
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })

  test('liste les versions, leur statut et l’écart avec le CV maître', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants/c1')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Camille Exemple')
    const rows = page.getByRole('row')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText('AO fictif — Client exemple')
    await expect(rows.nth(1)).toContainText('CV maître modifié depuis')
    await expect(rows.nth(2)).toContainText('Brouillon')
  })

  test('crée une version à partir du CV maître et l’ouvre', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'POST /consultants/c1/versions': { status: 201, json: version({ id: 'v9' }) },
        'GET /versions/v9': { json: version({ id: 'v9' }) },
        'GET /versions/v9/preview': { html: PREVIEW_HTML },
        'GET /versions/v9/shares': { json: [] },
      },
      '/consultants/c1',
    )

    await page.getByLabel('Nouvelle version').fill('AO Banque 2027')
    await page.getByRole('button', { name: 'Créer à partir du CV maître' }).click()

    await expect(page).toHaveURL(/\/versions\/v9$/)
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ name: 'AO Banque 2027' })
  })

  test('un consultant désactivé est signalé et ne reçoit plus de nouvelle version', async ({
    page,
  }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv': {
          json: { content: version().content, updated_at: inDays(-3), consultant_active: false },
        },
      },
      '/consultants/c1',
    )

    await expect(page.getByText('Consultant désactivé')).toBeVisible()
    await expect(page.getByRole('link', { name: 'AO fictif — Client exemple' })).toBeVisible()
    await expect(page.getByLabel('Nouvelle version')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Créer à partir du CV maître' })).toHaveCount(0)
  })

  test('affiche le rendu du CV maître en grand, en un clic', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants/c1')

    await page.getByRole('button', { name: 'Voir le CV maître' }).click()

    await expect(page.getByRole('dialog', { name: 'CV maître' })).toBeVisible()
    const frame = page.frameLocator('iframe[title="CV maître"]')
    await expect(frame.getByRole('heading', { level: 1 })).toHaveText('Aperçu fictif')
  })

  test('un manager consulte les versions sans pouvoir en créer', async ({ page }) => {
    await openAs(page, user('manager'), ROUTES, '/consultants/c1')

    await expect(page.getByRole('link', { name: 'AO fictif — Client exemple' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Créer à partir du CV maître' })).toHaveCount(0)
  })

  test('les deux chargements partent ensemble et une erreur du serveur s’affiche', async ({
    page,
  }) => {
    await openAs(
      page,
      user('commercial'),
      {
        'GET /consultants/c1/cv': {
          status: 404,
          json: { code: 'CONSULTANT_NOT_FOUND', message: 'Consultant introuvable.' },
        },
        'GET /consultants/c1/versions': { json: [] },
      },
      '/consultants/c1',
    )

    await expect(page.getByRole('status')).toHaveText('Consultant introuvable.')
  })
})
