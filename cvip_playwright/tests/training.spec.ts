import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, user } from './support/data'

/** Calendar date `days` days from today, as the date fields hold it. */
const day = (days: number) => inDays(days).slice(0, 10)

/** Fictional CV with a degree, an expired certification and one expiring within 90 days. */
const CONTENT = {
  ...cvContent(),
  certifications: [
    {
      title: 'Certification ancienne',
      organization: 'Organisme fictif',
      obtained_on: day(-1500),
      expires_on: day(-400),
    },
    {
      title: 'Certification à renouveler',
      organization: null,
      obtained_on: day(-300),
      expires_on: day(30),
    },
  ],
}

/** API of the screen: the master CV, saved back as sent. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': { json: { content: CONTENT, updated_at: inDays(-3) } },
  'PUT /consultants/c1/cv': ({ body }) => ({
    json: { content: (body as { content: unknown }).content, updated_at: inDays(0) },
  }),
  'GET /certifications/suggest': ({ query }) => ({
    json:
      query.get('q') === 'Cert'
        ? [{ id: 'k1', name: 'Certification fictive', organization: 'Organisme fictif' }]
        : [],
  }),
}

/** Content sent by a save. */
type Saved = { content: typeof CONTENT }

test.describe('Formations et langues', () => {
  test('liste diplômes, certifications et langues, l’expiration écrite en toutes lettres', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formations et langues')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Diplômes',
      'Certifications et formations continues',
      'Langues',
    ])
    await expect(page.getByRole('listitem').filter({ hasText: 'ancienne' })).toContainText(
      'Expirée',
    )
    await expect(page.getByRole('listitem').filter({ hasText: 'renouveler' })).toContainText(
      'Expire bientôt',
    )
    await expect(page.getByRole('listitem').filter({ hasText: 'Français' })).toContainText(
      'C2, maîtrise',
    )
    const [viewport, width] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(width).toBeLessThanOrEqual(viewport!)
  })

  test('ajoute une certification choisie au clavier dans le catalogue commun', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await page.getByRole('button', { name: 'Ajouter une certification' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une certification' })
    const title = dialog.getByRole('combobox', { name: 'Intitulé' })
    await expect(title).toBeFocused()
    await title.fill('Cert')
    await expect(dialog.getByRole('option')).toHaveText(['Certification fictive'])
    await expectNoA11yViolations(page)
    await title.press('ArrowDown')
    await title.press('Enter')
    await dialog.getByLabel('Obtenue le').fill('2025-01-15')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog).toBeHidden()
    await expect(page.locator('.toast')).toContainText('Enregistré')
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.certifications[2]).toEqual({
      title: 'Certification fictive',
      organization: null,
      obtained_on: '2025-01-15',
      expires_on: null,
    })
  })

  test('refuse une expiration antérieure à l’obtention, en le disant', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await page.getByRole('button', { name: 'Ajouter une certification' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une certification' })
    await dialog.getByRole('combobox', { name: 'Intitulé' }).fill('Fictive')
    await dialog.getByLabel('Obtenue le').fill('2025-01-15')
    const expiry = dialog.getByLabel('Expire le (facultatif)')
    await expiry.fill('2024-01-15')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(
      dialog.getByText('La date d’expiration ne peut pas précéder la date d’obtention.'),
    ).toBeVisible()
    await expect(expiry).toHaveAttribute('aria-invalid', 'true')
    await expectNoA11yViolations(page)
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  test('retire une certification après confirmation, puis l’annule', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await page.getByRole('button', { name: 'Modifier « Certification ancienne »' }).click()
    await page.getByRole('button', { name: 'Retirer de mon CV' }).click()
    const confirm = page.getByRole('dialog', { name: 'Retirer cette certification ?' })
    await expect(confirm).toBeVisible()
    await expectNoA11yViolations(page)
    await confirm.getByRole('button', { name: 'Retirer la certification' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: 'ancienne' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Annuler' }).click()

    await expect(page.getByRole('listitem').filter({ hasText: 'ancienne' })).toHaveCount(1)
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.certifications).toHaveLength(2)
  })

  test('ajoute une langue choisie dans la liste', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await page.getByRole('button', { name: 'Ajouter une langue' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une langue' })
    await dialog.getByLabel('Langue').selectOption({ label: 'Espagnol' })
    await dialog.getByLabel('Niveau').selectOption('B1')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('listitem').filter({ hasText: 'Espagnol' })).toContainText(
      'B1, seuil',
    )
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.languages.at(-1)).toEqual({ code: 'es', level: 'B1' })
  })
})
