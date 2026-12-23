import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, PREVIEW_HTML, user } from './support/data'

/** API of « Mon CV »: the master CV and its rendering. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': {
    json: { content: cvContent(), updated_at: inDays(-3), confirmed_at: null },
  },
  'GET /consultants/c1/cv/preview': { html: PREVIEW_HTML },
  'GET /skill-levels': { json: [] },
}

/** The rendering of the CV. */
const sheet = (page: Page) => page.frameLocator('iframe[title="Mon CV"]')

/** The box of what is left to fill. */
const completion = (page: Page) => page.getByRole('complementary', { name: 'Compléter mon CV' })

test.describe('Mon CV', () => {
  test('montre le CV tel que le client le lit et ce qui reste à compléter', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mon CV')
    await expect(page.getByText('Dernière mise à jour il y a 3 jours.')).toBeVisible()
    await expect(sheet(page).getByRole('heading', { name: 'Aperçu fictif' })).toBeVisible()
    await expect(completion(page).getByRole('link')).toHaveText([
      /Profil\s*Complet/,
      /Parcours\s*Complet/,
      /Compétences\s*1 à ajouter/,
      /Formations et langues\s*Complet/,
      /Expertise IA\s*Complet/,
    ])

    const [viewport, width] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(width).toBeLessThanOrEqual(viewport!)
  })

  test('place « Compléter mon CV » à droite du CV, ou au-dessus sur un petit écran', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    const card = (await completion(page).boundingBox())!
    const cv = (await page.locator('iframe[title="Mon CV"]').boundingBox())!

    if (page.viewportSize()!.width > 1080) expect(card.x).toBeGreaterThan(cv.x + cv.width)
    else expect(card.y + card.height).toBeLessThanOrEqual(cv.y)
  })

  test('mène d’une rubrique du CV à sa page', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    await expect(sheet(page).getByRole('heading', { name: 'Aperçu fictif' })).toBeVisible()

    await page.locator('[data-zone="skills"]').click()

    await expect(page).toHaveURL(/\/mon-cv\/competences$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compétences')
  })

  test('mène « Expertise IA » à son champ, dans le Profil', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      { ...ROUTES, 'GET /sectors': { json: [] }, 'GET /consultants/cities': { json: [] } },
      '/mon-cv',
    )

    await completion(page)
      .getByRole('link', { name: /Expertise IA/ })
      .click()

    await expect(page).toHaveURL(/\/mon-cv\/profil#ai-expertise$/)
    const field = page.getByRole('textbox', { name: 'Expertise IA' })
    await expect(field).toBeInViewport()
    await expect(field).toBeFocused()
  })

  test('déclare le CV encore à jour, sans l’enregistrer', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      { ...ROUTES, 'POST /consultants/c1/cv/confirm': { json: { confirmed_at: inDays(0) } } },
      '/mon-cv',
    )

    await page.getByRole('button', { name: 'Mon CV est à jour' }).click()

    await expect(page.getByText('Confirmé à jour aujourd’hui.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mon CV est à jour' })).toHaveCount(0)
    expect(calls.filter((call) => call.method === 'PUT')).toEqual([])
  })

  test('relit un CV modifié ailleurs au lieu de le déclarer à jour', async ({ page }) => {
    let reads = 0
    await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv': () => ({
          json: {
            content: cvContent(),
            updated_at: inDays(++reads === 1 ? -3 : -2),
            confirmed_at: null,
          },
        }),
        'POST /consultants/c1/cv/confirm': {
          status: 409,
          json: { code: 'CV_CONFLICT', message: 'Ce CV a été modifié depuis son ouverture.' },
        },
      },
      '/mon-cv',
    )

    await page.getByRole('button', { name: 'Mon CV est à jour' }).click()

    await expect(page.getByText('Ce CV a été modifié depuis son ouverture.')).toBeVisible()
    await expect(page.getByText('Dernière mise à jour il y a 1 jour.')).toBeVisible()
    await expectNoA11yViolations(page)
  })

  test('propose de réessayer quand le CV ne se dessine pas', async ({ page }) => {
    let asked = 0
    await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv/preview': () =>
          ++asked === 1
            ? { status: 500, json: { code: 'INTERNAL_ERROR', message: 'Erreur interne.' } }
            : { html: PREVIEW_HTML },
      },
      '/mon-cv',
    )
    const alert = page.getByRole('alert')
    await expect(alert).toBeVisible()
    await expectNoA11yViolations(page)

    await alert.getByRole('button', { name: 'Réessayer' }).click()

    await expect(sheet(page).getByRole('heading', { name: 'Aperçu fictif' })).toBeVisible()
    await expect(alert).toHaveCount(0)
  })

  test('télécharge le PDF du CV sous le nom donné par le serveur', async ({ page }) => {
    const pdf = {
      html: '%PDF-1.7 fictif',
      headers: { 'Content-Disposition': 'attachment; filename="Exemple-Camille-CV.pdf"' },
    }
    await openAs(
      page,
      user('consultant'),
      { ...ROUTES, 'GET /consultants/c1/cv/pdf': pdf },
      '/mon-cv',
    )

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Télécharger le PDF' }).click()

    expect((await download).suggestedFilename()).toBe('Exemple-Camille-CV.pdf')
  })

  test('affiche l’erreur du serveur quand le CV ne se charge pas', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      {
        'GET /consultants/c1/cv': {
          status: 404,
          json: { code: 'NOT_FOUND', message: 'CV introuvable.' },
        },
      },
      '/mon-cv',
    )

    await expect(page.getByText('CV introuvable.')).toBeVisible()
  })
})
