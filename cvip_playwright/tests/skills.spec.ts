import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, SKILL_LEVELS, user } from './support/data'

/** Referential skill as returned by the suggestions route. */
const suggestion = (name: string, category: string | null, consultant_count: number) => ({
  id: name,
  name,
  kind: 'technical',
  category,
  consultant_count,
})

/** Skill as sent by a save. */
type SavedSkill = {
  name: string
  category?: string | null
  level: number | null
  years: number | null
}

/** Categories the referential gives back to the saved skills, by name. */
const CATEGORIES: Record<string, string> = { Scrum: 'Agilité', Kafka: 'Data' }

/** API of a screen holding these skills: each save is answered with the categories of the referential. */
const withSkills = (skills: SavedSkill[]): MockRoutes => ({
  ...ROUTES,
  'GET /consultants/c1/cv': {
    json: { content: { ...cvContent(), skills }, updated_at: inDays(-3) },
  },
})

/** `count` skills over two categories. */
const manySkills = (count: number): SavedSkill[] =>
  Array.from({ length: count }, (_, i) => ({
    name: `Compétence fictive ${i + 1}`,
    category: i % 2 ? 'Outils & technos' : 'Méthodes',
    level: (i % 5) + 1,
    years: i % 3 ? i : null,
  }))

/** API of the screen: the master CV saved back as sent, the scale and the suggestions. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': { json: { content: cvContent(), updated_at: inDays(-3) } },
  'PUT /consultants/c1/cv': ({ body }) => {
    const { content } = body as { content: { skills: SavedSkill[] } }
    const skills = content.skills.map((skill) => ({
      category: CATEGORIES[skill.name] ?? null,
      ...skill,
    }))
    return { json: { content: { ...content, skills }, updated_at: inDays(0) } }
  },
  'GET /skill-levels': { json: SKILL_LEVELS },
  'GET /skills/suggest': ({ query }) => ({
    json:
      query.get('q') === 'Typ'
        ? [suggestion('TypeScript', 'Langages', 31), suggestion('Type ORM', null, 1)]
        : [],
  }),
}

/** Body of a save. */
type Saved = { content: { skills: SavedSkill[] } }

/** Rows of the skills of a category. */
const rowsOf = (page: Page, category: string) =>
  page.getByRole('list', { name: category }).getByRole('listitem')

/** Checks that nothing scrolls sideways, even on a phone. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const [viewport, width] = await page.evaluate<number[]>(
    '[innerWidth, document.documentElement.scrollWidth]',
  )
  expect(width).toBeLessThanOrEqual(viewport!)
}

test.describe('Mes compétences', () => {
  test('liste les compétences par catégorie, niveau en pastilles et en texte', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mes compétences')
    await expect(page.getByText('2 compétences déclarées')).toBeVisible()
    const agile = rowsOf(page, 'Agilité')
    const data = rowsOf(page, 'Data')
    await expect(agile).toHaveCount(1)
    await expect(agile).toContainText('Scrum')
    await expect(agile).toContainText('Confirmé')
    await expect(agile).toContainText('5 ans')
    await expect(data).toContainText('Kafka')
    await expect(data).toContainText('Intermédiaire')
    await expect(page.getByText('Niveaux : 1 Notions · 2 Débutant')).toBeVisible()

    // Dots and years line up from one group to the next, whatever the level name.
    for (const cell of ['.meter__dots', '.skill-row__years']) {
      const edge = async (row: typeof agile) => {
        const box = (await row.locator(cell).boundingBox())!
        return cell === '.meter__dots' ? box.x : box.x + box.width
      }
      expect(await edge(data)).toBeCloseTo(await edge(agile), 0)
    }
    await expectNoSidewaysScroll(page)
  })

  test('ajoute une compétence choisie au clavier dans le référentiel', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')
    const field = page.getByRole('combobox', { name: 'Compétence', exact: true })

    await field.fill('Typ')
    const suggestions = page.getByRole('listbox', { name: 'Suggestions' })
    await expect(suggestions.getByRole('option')).toHaveText([
      'TypeScript Langages · 31 consultants',
      'Type ORM Autres compétences · 1 consultant',
    ])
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

    await expect(rowsOf(page, 'Data')).toContainText('Dans 1 expérience, 3 ans')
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

  test('modifie, déplace dans sa catégorie puis retire une compétence', async ({ page }) => {
    const skills = [...cvContent().skills, { name: 'Spark', category: 'Data', level: 2, years: 1 }]
    const calls = await openAs(page, user('consultant'), withSkills(skills), '/mon-cv/competences')
    /** Skills sent by the last save. */
    const lastSaved = () =>
      (calls.findLast((call) => call.method === 'PUT')?.body as Saved).content.skills

    await page.getByRole('button', { name: 'Modifier « Kafka »' }).click()
    await expect(page.getByRole('heading', { name: 'Modifier « Kafka »' })).toBeVisible()
    await page.getByLabel('Années de pratique').fill('4')
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Compétence modifiée.')
    expect(lastSaved()[1]).toEqual({ name: 'Kafka', level: 3, years: 4 })

    const up = page.getByRole('button', { name: 'Monter la compétence Spark' })
    await up.press('Enter')
    await expect(page.getByRole('status')).toHaveText('Ordre enregistré.')
    expect(lastSaved().map((skill) => skill.name)).toEqual(['Scrum', 'Spark', 'Kafka'])
    await expect(up).toBeFocused()

    await page.getByRole('button', { name: 'Retirer « Scrum »' }).click()
    await expect(page.getByRole('status')).toHaveText('Compétence retirée.')
    expect(lastSaved().map((skill) => skill.name)).toEqual(['Spark', 'Kafka'])
  })

  test('déplace une catégorie entière et signale les flèches sans effet', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')
    const up = page.getByRole('button', { name: 'Monter la catégorie Data' })
    await expect(page.getByRole('button', { name: 'Monter la compétence Kafka' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await expect(up).toHaveAttribute('aria-disabled', 'false')

    await up.press('Enter')

    await expect(page.getByRole('status')).toHaveText('Ordre enregistré.')
    await expect(page.locator('.skill-group__title')).toHaveText(['Data', 'Agilité'])
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.skills.map((skill) => skill.name)).toEqual(['Kafka', 'Scrum'])
    // Now first: the button says so and keeps the focus.
    await expect(up).toHaveAttribute('aria-disabled', 'true')
    await expect(up).toBeFocused()
    await expectNoSidewaysScroll(page)
  })

  test('vide le panneau quand la compétence qu’il modifie est retirée', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')
    await page.getByRole('button', { name: 'Modifier « Scrum »' }).click()

    await page.getByRole('button', { name: 'Retirer « Scrum »' }).click()

    await expect(page.getByRole('status')).toHaveText('Compétence retirée.')
    await expect(page.getByRole('heading', { name: 'Ajouter depuis le référentiel' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Compétence', exact: true })).toHaveValue('')
  })

  test('replie une liste longue et l’affiche en entier à la demande', async ({ page }) => {
    await openAs(page, user('consultant'), withSkills(manySkills(14)), '/mon-cv/competences')
    const rows = page.locator('.skill-row')
    await expect(rows).toHaveCount(8)

    const more = page.getByRole('button', { name: 'Afficher les 6 autres compétences' })
    await expect(more).toHaveAttribute('aria-expanded', 'false')
    await more.press('Enter')

    await expect(rows).toHaveCount(14)
    const fold = page.getByRole('button', { name: 'Réduire la liste' })
    await expect(fold).toHaveAttribute('aria-expanded', 'true')
    await expect(fold).toBeFocused()
    await expectNoSidewaysScroll(page)
  })

  test('explique ce qui est calculé et ce qui est déclaré', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/competences')

    const panel = page.getByRole('region', { name: 'Comment c’est calculé' })
    await expect(panel).toContainText('déduits des expériences de votre CV')
    await expect(panel).toContainText('Le niveau est déclaratif')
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
