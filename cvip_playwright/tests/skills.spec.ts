import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, SKILL_LEVELS, user } from './support/data'

/** Skill as sent by a save. */
type SavedSkill = {
  name: string
  category?: string | null
  level: number | null
  years: number | null
}

/** Body of a save. */
type Saved = { content: { skills: SavedSkill[] } }

/** Categories the referential gives back to the saved skills, by name. */
const CATEGORIES: Record<string, string> = { Scrum: 'Agilité', Kafka: 'Data', Jira: 'Outils' }

/** Referential skill as returned by the suggestions route. */
const suggestion = (name: string, category: string | null, consultant_count: number) => ({
  id: name,
  name,
  kind: 'technical',
  category,
  consultant_count,
})

/** API of the screen: the master CV saved back with the categories, the scale and the suggestions. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': { json: { content: cvContent(), updated_at: inDays(-3) } },
  'PUT /consultants/c1/cv': ({ body }) => {
    const { content } = body as { content: { skills: SavedSkill[] } }
    const skills = content.skills.map((skill) => ({
      ...skill,
      category: skill.category ?? CATEGORIES[skill.name] ?? null,
    }))
    return { json: { content: { ...content, skills }, updated_at: inDays(0) } }
  },
  'GET /skill-levels': { json: SKILL_LEVELS },
  'GET /skills/suggest': ({ query }) => ({
    json: query.get('q') === 'Ka' ? [suggestion('Kafka', 'Data', 12)] : [],
  }),
}

/** Opens the screen. */
const open = (page: Page, routes: MockRoutes = ROUTES) =>
  openAs(page, user('consultant'), routes, '/mon-cv/competences')

/** Row of a skill. */
const row = (page: Page, name: string) => page.locator(`[data-skill="${name}"]`)

/** Checks that nothing scrolls sideways, even on a phone. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const [viewport, width] = await page.evaluate<number[]>(
    '[innerWidth, document.documentElement.scrollWidth]',
  )
  expect(width).toBeLessThanOrEqual(viewport!)
}

test.describe('Compétences', () => {
  test('range les compétences par catégorie, niveau, années et usage', async ({ page }) => {
    await open(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compétences')
    await expect(page.getByText('2 compétences.')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Citées dans votre parcours',
      /Agilité/,
      /Data/,
    ])
    await expect(row(page, 'Scrum')).toContainText('Confirmé')
    await expect(row(page, 'Scrum').getByLabel('Années de pratique, Scrum')).toHaveValue('5')
    await page.getByRole('button', { name: 'Ce que dit mon parcours' }).click()
    await expect(page.getByText('déduits des expériences de votre CV')).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('garde le retrait d’une compétence sur la ligne de son nom', async ({ page }) => {
    await open(page)

    const name = (await row(page, 'Scrum').locator('b').boundingBox())!
    const remove = (await row(page, 'Scrum')
      .getByRole('button', { name: 'Retirer Scrum' })
      .boundingBox())!

    expect(Math.abs(remove.y + remove.height / 2 - (name.y + name.height / 2))).toBeLessThan(12)
  })

  test('garde le libellé du niveau à côté des années, sans les superposer', async ({ page }) => {
    await open(page)
    await expect(row(page, 'Kafka')).toBeVisible()

    const overlapping = await page.locator('[data-skill]').evaluateAll((rows) =>
      rows
        .filter((skill) => {
          const range = skill.ownerDocument.createRange()
          range.selectNodeContents(skill.querySelector('.skill__level')!)
          const text = range.getBoundingClientRect()
          const years = skill.querySelector('.skill__years')!.getBoundingClientRect()
          return (
            text.right > years.left &&
            text.left < years.right &&
            text.bottom > years.top &&
            text.top < years.bottom
          )
        })
        .map((skill) => skill.getAttribute('data-skill')),
    )

    expect(overlapping).toEqual([])
    await expectNoSidewaysScroll(page)
  })

  test('change le niveau et les années, enregistrés aussitôt', async ({ page }) => {
    const calls = await open(page)
    const lastSaved = () =>
      (calls.findLast((call) => call.method === 'PUT')?.body as Saved).content.skills

    await row(page, 'Kafka').getByRole('button', { name: 'Expert' }).click()
    await expect(row(page, 'Kafka')).toContainText('Expert')
    await row(page, 'Kafka').getByLabel('Années de pratique, Kafka').fill('4')
    await row(page, 'Kafka').getByLabel('Années de pratique, Kafka').press('Tab')

    await expect.poll(() => lastSaved()[1]).toMatchObject({ level: 5, years: 4 })
  })

  test('montre ce qui est déjà dans le CV et y mène', async ({ page }) => {
    await open(page)

    await page.getByLabel('Ajouter une compétence').fill('Ka')
    await expect(page.getByText('Déjà dans votre CV')).toBeVisible()
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Voir Kafka dans votre CV' }).click()

    await expect(row(page, 'Kafka').getByRole('button', { name: 'Notions' })).toBeFocused()
  })

  test('ajoute une compétence citée dans le parcours, puis la retire', async ({ page }) => {
    const calls = await open(page)

    await page.getByRole('button', { name: 'Ajouter Jira, citée dans votre parcours' }).click()
    await expect(page.getByText('Jira ajoutée. Indiquez votre niveau.')).toBeVisible()
    await expect(row(page, 'Jira')).toContainText('À choisir')

    await page.getByRole('button', { name: 'Retirer Jira' }).click()
    const dialog = page.getByRole('dialog', { name: 'Retirer cette compétence ?' })
    await expect(dialog).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Retirer la compétence' }).click()

    await expect(row(page, 'Jira')).toHaveCount(0)
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.skills.map((skill) => skill.name)).toEqual(['Scrum', 'Kafka'])
  })

  test('crée une compétence que le référentiel ne connaît pas', async ({ page }) => {
    const calls = await open(page, {
      ...ROUTES,
      'GET /skill-categories': {
        json: [{ id: 'k1', name: 'Outils', name_en: null, skill_count: 3 }],
      },
      'POST /skills/resolve': { status: 201, json: { id: 'n1', name: 'Bun' } },
    })

    await page.getByLabel('Ajouter une compétence').fill('Bun')
    await expect(page.getByText('les RH la vérifient ensuite')).toBeVisible()
    await page.getByLabel('Catégorie').selectOption({ label: 'Outils' })
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Créer « Bun »' }).click()

    await expect(row(page, 'Bun')).toBeVisible()
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.skills.at(-1)).toEqual({ name: 'Bun', level: null, years: null })
    expect(calls.find((call) => call.path === '/skills/resolve')?.body).toEqual({
      name: 'Bun',
      category_id: 'k1',
    })
  })

  test('déplace une catégorie au clavier', async ({ page }) => {
    const calls = await open(page)

    await page.getByRole('button', { name: /Déplacer Data/ }).press('ArrowUp')

    await expect(page.getByText('Ordre enregistré')).toBeVisible()
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.skills.map((skill) => skill.name)).toEqual(['Kafka', 'Scrum'])
  })
})
