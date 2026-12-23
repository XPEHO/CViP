import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, sector, user } from './support/data'

/** API of the screen: the master CV and the city, saved back as sent. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': {
    json: { content: cvContent(), updated_at: inDays(-3), city: null },
  },
  'PUT /consultants/c1/cv': ({ body }) => ({
    json: { content: (body as { content: unknown }).content, updated_at: inDays(0), city: null },
  }),
  'PUT /consultants/c1/city': ({ body }) => ({ json: body }),
  'GET /consultants/cities': { json: ['Lille', 'Nantes'] },
  'GET /sectors': { json: [sector({ name_fr: 'Distribution' }), sector({ id: 'r2' })] },
}

test.describe('Profil', () => {
  test('présente le titre, la synthèse, les secteurs et la ville', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/profil')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Profil')
    await expect(page.getByLabel('Prénom et nom')).toHaveValue('Camille Exemple')
    await expect(page.getByLabel('Titre', { exact: true })).toHaveValue('Product Owner')
    await expect(page.getByRole('checkbox', { name: 'Distribution' })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: 'Énergie' })).not.toBeChecked()
    const [viewport, width] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(width).toBeLessThanOrEqual(viewport!)
  })

  test('montre l’aide de la ville et des secteurs derrière un « i »', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/profil')
    const help = page.getByRole('tooltip')
    const city = page.getByRole('button', { name: 'Aide : ville' })
    await expect(help).toHaveCount(0)

    // By the pointer or a touch, then closed without leaving the button.
    await city.click()
    await expect(help).toHaveText(/les commerciaux la voient/)
    await expectNoA11yViolations(page)
    // The help can be clicked, to read or select it.
    await help.click()
    await expect(help).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(help).toHaveCount(0)

    // By the keyboard alone, the pointer out of the way: the page scrolls under it.
    await page.mouse.move(0, 0)
    await page.getByRole('button', { name: 'Aide : secteurs' }).focus()
    await expect(help).toHaveText(/ils figurent sur votre CV/)
    await page.getByLabel('Titre', { exact: true }).focus()
    await expect(help).toHaveCount(0)
  })

  test('choisit un secteur d’un clic sur sa pastille, ou au clavier', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/profil')
    const energy = page.getByRole('checkbox', { name: 'Énergie' })

    await page.getByRole('group', { name: 'Secteurs' }).getByText('Énergie').click()
    await expect(energy).toBeChecked()
    await energy.press('Space')
    await expect(energy).not.toBeChecked()
  })

  test('écrit l’Expertise IA et l’enregistre', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/profil')

    await page.getByRole('textbox', { name: 'Expertise IA' }).fill('Revue de code assistée.')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('CV enregistré')).toBeVisible()
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as {
      content: { ai_expertise: string }
    }
    expect(saved.content.ai_expertise).toBe('Revue de code assistée.')
  })

  test('demande confirmation avant de quitter une saisie non enregistrée', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/profil')
    const field = page.getByRole('textbox', { name: 'Expertise IA' })
    await field.fill('En cours d’écriture.')
    // In the menu of a computer as in the bar of a phone.
    const link = page.getByRole('link', { name: 'Parcours', exact: true }).filter({ visible: true })

    await link.click()
    const dialog = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    await expect(dialog).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Rester ici' }).click()
    await expect(field).toContainText('En cours d’écriture.')

    await link.click()
    await dialog.getByRole('button', { name: 'Ne pas enregistrer' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Parcours')
  })

  test('enregistre le CV et la ville d’un seul geste', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/profil')

    await page.getByLabel('Titre', { exact: true }).fill('Responsable produit')
    await page.getByLabel('Ville (facultative)').fill('Lille')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('CV enregistré')).toBeVisible()
    const saved = calls.filter((call) => call.method === 'PUT')
    expect(saved.map((call) => call.path)).toEqual(['/consultants/c1/cv', '/consultants/c1/city'])
    expect(saved[1]!.body).toEqual({ city: 'Lille' })
  })
})
