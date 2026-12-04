import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, PREVIEW_HTML, user } from './support/data'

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
}

/** Content sent by the last save. */
type Saved = { content: typeof CONTENT }

test.describe('Formations & certifications', () => {
  test('compte et liste diplômes et certifications, la validité écrite en toutes lettres', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formations & certifications')
    await expect(page.getByRole('definition')).toHaveText(['1', '2', '1', '1'])
    const rows = page.getByRole('table').getByRole('row')
    await expect(rows).toHaveCount(4)
    await expect(rows.filter({ hasText: 'Certification ancienne' })).toContainText('Expirée le')
    await expect(rows.filter({ hasText: 'Certification à renouveler' })).toContainText(
      'Expire bientôt le',
    )
    await expect(rows.filter({ hasText: 'Master fictif' })).toContainText('Diplôme')

    // Neither the page nor the table scrolls sideways, even on a phone.
    const [viewport, pageWidth, tableWidth, frame] = await page.evaluate<number[]>(
      `[innerWidth, document.documentElement.scrollWidth,
        document.querySelector('.table-scroll').scrollWidth,
        document.querySelector('.table-scroll').clientWidth]`,
    )
    expect(pageWidth).toBeLessThanOrEqual(viewport!)
    expect(tableWidth).toBeLessThanOrEqual(frame!)
  })

  test('ajoute une certification choisie au clavier dans le catalogue commun', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /certifications/suggest': ({ query }) => ({
          json:
            query.get('q') === 'Cert'
              ? [{ id: 'k1', name: 'Certification fictive', organization: 'Organisme fictif' }]
              : [],
        }),
      },
      '/mon-cv/formations',
    )
    await page.getByRole('button', { name: 'Ajouter' }).click()
    await expect(page.getByLabel('Type')).toBeFocused()

    const title = page.getByRole('combobox', { name: 'Intitulé (catalogue commun)' })
    await title.fill('Cert')
    await expect(page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option')).toHaveText(
      ['Certification fictive'],
    )
    await expectNoA11yViolations(page)
    await title.press('ArrowDown')
    await title.press('Enter')
    await page.getByLabel('Organisme').fill('Organisme fictif')
    await page.getByLabel('Obtenu le').fill('2025-01-15')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Entrée ajoutée.')
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(5)
    const saved = calls.find((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.certifications[2]).toEqual({
      title: 'Certification fictive',
      organization: 'Organisme fictif',
      obtained_on: '2025-01-15',
      expires_on: null,
    })
  })

  test('refuse une expiration antérieure à l’obtention, en le disant', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await page.getByRole('combobox', { name: 'Intitulé (catalogue commun)' }).fill('Fictive')
    await page.getByLabel('Obtenu le').fill('2025-01-15')
    const expiry = page.getByLabel('Expire le (vide si sans fin)')
    await expiry.fill('2024-01-15')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(
      page.getByText('La date d’expiration ne peut pas précéder la date d’obtention.'),
    ).toBeVisible()
    await expect(expiry).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('#training-expires:invalid')).toHaveCount(1)
    await expectNoA11yViolations(page)
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  test('demande confirmation avant de quitter la page avec une saisie en cours', async ({
    page,
  }) => {
    await openAs(
      page,
      user('consultant'),
      { ...ROUTES, 'GET /skill-levels': { json: [] } },
      '/mon-cv/formations',
    )
    const title = page.getByRole('combobox', { name: 'Intitulé (catalogue commun)' })
    await title.fill('Certification en cours')
    const link = page.getByRole('navigation').getByRole('link', { name: 'Mes compétences' })

    await link.click()
    const dialog = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    await expect(dialog).toBeVisible()
    await expectNoA11yViolations(page)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(title).toHaveValue('Certification en cours')

    await link.click()
    await dialog.getByRole('button', { name: 'Quitter sans enregistrer' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mes compétences')
  })

  test('modifie un diplôme puis retire une certification', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/formations')

    await page.getByRole('button', { name: 'Modifier « Master fictif »' }).click()
    await expect(page.getByRole('heading', { name: 'Modifier l’entrée' })).toBeVisible()
    await expect(page.getByLabel('Diplôme', { exact: true })).toBeFocused()
    await page.getByLabel('Année').fill('2015')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByRole('status')).toHaveText('Entrée modifiée.')

    await page.getByRole('button', { name: 'Retirer « Certification ancienne »' }).click()
    await expect(page.getByRole('status')).toHaveText('Entrée retirée.')

    const [edited, removed] = calls.filter((call) => call.method === 'PUT') as {
      body: Saved
    }[]
    expect(edited!.body.content.education[0]!.year).toBe(2015)
    expect(removed!.body.content.certifications.map((c) => c.title)).toEqual([
      'Certification à renouveler',
    ])
  })

  test('s’ouvre depuis le menu et depuis le résumé de Mon CV', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv/preview': { html: PREVIEW_HTML },
        'GET /consultants/c1/versions': { json: [] },
      },
      '/mon-cv',
    )
    await expect(
      page.getByRole('navigation').getByRole('link', { name: 'Formations & certifications' }),
    ).toBeVisible()

    await page.getByRole('link', { name: 'Gérer les formations et certifications' }).click()

    await expect(page).toHaveURL(/\/mon-cv\/formations$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formations & certifications')
  })
})
