import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, user } from './support/data'

/** Fictional scale of the referential. */
const LEVELS = ['Notions', 'Débutant', 'Intermédiaire', 'Confirmé', 'Expert'].map((label, i) => ({
  id: `l${i + 1}`,
  label_fr: label,
  label_en: null,
  rank: i + 1,
  active: true,
}))

/** Referential skill as returned by the suggestions route. */
const suggestion = (name: string) => ({ id: name, name, kind: 'technical', category: null })

/** API of the screen: the master CV saved back as sent, the scale and the suggestions. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': { json: { content: cvContent(), updated_at: inDays(-3) } },
  'PUT /consultants/c1/cv': ({ body }) => ({
    json: { content: (body as { content: unknown }).content, updated_at: inDays(0) },
  }),
  'GET /skill-levels': { json: LEVELS },
  'GET /skills/suggest': ({ query }) => ({
    json: query.get('q') === 'Typ' ? [suggestion('TypeScript'), suggestion('Type ORM')] : [],
  }),
}

/** Skills sent by the last save. */
type Saved = { content: { skills: { name: string; level: number | null; years: number | null }[] } }

test.describe('Mes compétences', () => {
  test('liste les compétences dans l’ordre du CV, niveau en pastilles et en texte', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mes compétences')
    await expect(page.getByText('2 compétences déclarées')).toBeVisible()
    const rows = page
      .getByRole('list', { name: 'Compétences, dans l’ordre du CV' })
      .getByRole('listitem')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('Scrum')
    await expect(rows.nth(0)).toContainText('Confirmé')
    await expect(rows.nth(0)).toContainText('5 ans')
    await expect(rows.nth(1)).toContainText('Kafka')
    await expect(rows.nth(1)).toContainText('Intermédiaire')
    await expect(page.getByText('Niveaux : 1 Notions · 2 Débutant')).toBeVisible()

    // Dots and years line up from one row to the next, whatever the length of the level name.
    const left = async (selector: string, row: number) =>
      (await rows.nth(row).locator(selector).boundingBox())!.x
    expect(await left('.meter__dots', 1)).toBeCloseTo(await left('.meter__dots', 0), 0)
    expect(await left('.skill-row__years', 1)).toBeCloseTo(await left('.skill-row__years', 0), 0)

    // Nothing scrolls sideways, even on a phone.
    const [viewport, width] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(width).toBeLessThanOrEqual(viewport!)
  })

  test('ajoute une compétence choisie au clavier dans le référentiel', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')
    const field = page.getByRole('combobox', { name: 'Compétence', exact: true })

    await field.fill('Typ')
    const suggestions = page.getByRole('listbox', { name: 'Suggestions' })
    await expect(suggestions.getByRole('option')).toHaveText(['TypeScript', 'Type ORM'])
    await expectNoA11yViolations(page)
    await field.press('ArrowDown')
    await field.press('Enter')
    await expect(field).toHaveValue('TypeScript')
    await page.getByLabel('Niveau').selectOption({ label: '4 · Confirmé' })
    await page.getByLabel('Années de pratique').fill('3')
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(page.getByRole('status')).toHaveText('Compétence ajoutée.')
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.skills.at(-1)).toEqual({ name: 'TypeScript', level: 4, years: 3 })
    await expect(page.getByText('3 compétences déclarées')).toBeVisible()
  })

  test('propose les compétences citées dans les expériences et montre leur usage', async ({
    page,
  }) => {
    const base = cvContent()
    const content = {
      ...base,
      experiences: [
        ...base.experiences,
        {
          company: 'Client B',
          title: 'Product Owner',
          start_date: '2019-01-01',
          end_date: '2021-12-31',
          description: 'Mission fictive.',
          skills: ['Kafka', 'Jira'],
        },
      ],
    }
    const calls = await openAs(
      page,
      user('consultant'),
      { ...ROUTES, 'GET /consultants/c1/cv': { json: { content, updated_at: inDays(-3) } } },
      '/mon-cv/competences',
    )

    const kafka = page
      .getByRole('list', { name: 'Compétences, dans l’ordre du CV' })
      .getByRole('listitem')
      .filter({ hasText: 'Kafka' })
    await expect(kafka).toContainText('Dans 1 expérience, 3 ans')
    const suggestions = page.getByRole('region', { name: 'Repérées dans vos expériences' })
    await suggestions.getByRole('button', { name: 'Ajouter Jira · 2 expériences' }).click()

    await expect(page.getByRole('combobox', { name: 'Compétence', exact: true })).toHaveValue(
      'Jira',
    )
    await expect(page.getByLabel('Niveau')).toBeFocused()
    await page.getByLabel('Niveau').selectOption({ label: '3 · Intermédiaire' })
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(page.getByRole('status')).toHaveText('Compétence ajoutée.')
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.skills.at(-1)?.name).toBe('Jira')
    expect(saved.content.skills.at(-1)?.level).toBe(3)
    await expect(suggestions).toHaveCount(0)
  })

  test('refuse une compétence déjà déclarée, le message à côté du champ', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')
    const field = page.getByRole('combobox', { name: 'Compétence', exact: true })

    await field.fill('scrum')
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(page.getByText('Cette compétence est déjà déclarée.')).toBeVisible()
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await expectNoA11yViolations(page)
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  test('modifie, déplace puis retire une compétence', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')
    /** Skills sent by the last save. */
    const lastSaved = () =>
      (calls.findLast((call) => call.method === 'PUT')?.body as Saved).content.skills

    await page.getByRole('button', { name: 'Modifier « Kafka »' }).click()
    await expect(page.getByRole('heading', { name: 'Modifier « Kafka »' })).toBeVisible()
    await page.getByLabel('Années de pratique').fill('4')
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Compétence modifiée.')
    expect(lastSaved()[1]).toEqual({ name: 'Kafka', level: 3, years: 4 })

    const up = page.getByRole('button', { name: 'Monter la compétence Kafka' })
    await up.click()
    await expect(page.getByRole('status')).toHaveText('Ordre enregistré.')
    expect(lastSaved().map((skill) => skill.name)).toEqual(['Kafka', 'Scrum'])
    await expect(up).toBeFocused()

    await page.getByRole('button', { name: 'Retirer « Scrum »' }).click()
    await expect(page.getByRole('status')).toHaveText('Compétence retirée.')
    expect(lastSaved().map((skill) => skill.name)).toEqual(['Kafka'])
  })

  test('demande confirmation avant de quitter la page avec une saisie en cours', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')
    const field = page.getByRole('combobox', { name: 'Compétence', exact: true })
    await field.fill('Kotlin')
    const link = page
      .getByRole('navigation')
      .getByRole('link', { name: 'Formations & certifications' })

    await link.click()
    const dialog = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Votre saisie dans le panneau n’est pas enregistrée')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Rester sur la page' }).click()
    await expect(dialog).toBeHidden()
    await expect(field).toHaveValue('Kotlin')

    await link.click()
    await dialog.getByRole('button', { name: 'Quitter sans enregistrer' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formations & certifications')
  })

  test('s’ouvre depuis le menu et depuis le résumé de « Mon CV »', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv/preview': { html: '<p>aperçu</p>' },
        'GET /consultants/c1/versions': { json: [] },
      },
      '/mon-cv',
    )
    const summary = page.getByRole('region', { name: 'Compétences' })
    await expect(summary).toContainText('Scrum')
    await expect(summary).toContainText('Confirmé')

    await expect(
      page.getByRole('navigation').getByRole('link', { name: 'Mes compétences' }),
    ).toBeVisible()
    await summary.getByRole('link', { name: 'Gérer mes compétences' }).click()
    await expect(page).toHaveURL(/\/mon-cv\/competences$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mes compétences')
  })
})
