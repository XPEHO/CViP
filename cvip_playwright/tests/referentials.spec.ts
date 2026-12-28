import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import type { MockRoutes, RecordedCall } from './support/api'
import { certification, referentialItem, sector, skill, SKILL_LEVELS, user } from './support/data'

const SKILLS = [
  skill({ id: 's1' }),
  skill({ id: 's2', name: 'ReactJS', merged_into_id: 's1', active: false }),
  skill({ id: 's3', name: 'React.js', category_id: null, category: null }),
  skill({ id: 's4', name: 'Rust', needs_review: true }),
  skill({ id: 's5', name: 'Cobol', active: false }),
]

const CATEGORIES = [
  { id: 'k1', name: 'Front-end', name_en: 'Front end', skill_count: 3 },
  { id: 'k2', name: 'Outils', name_en: null, skill_count: 0 },
]

const CERTIFICATIONS = [certification({ id: 'c1' }), certification({ id: 'c2', name: 'AWS SAA' })]

const SECTORS = [sector({ id: 'x1' })]

/** Simulated referential at `path`: the list, and every write answering with the item. */
function referential(path: string, items: object[]): MockRoutes {
  return {
    [`GET ${path}`]: { json: items },
    [`POST ${path}`]: ({ body }) => ({
      status: 201,
      json: referentialItem({ id: 'n1', ...(body as object) }),
    }),
    [`PATCH ${path}/:id`]: ({ params, body }) => ({
      json: referentialItem({ id: params.id, ...(body as object) }),
    }),
    [`POST ${path}/:id/merge`]: { json: items[0] },
  }
}

const ROUTES: MockRoutes = {
  ...referential('/skills', SKILLS),
  ...referential('/skill-levels', SKILL_LEVELS),
  ...referential('/certifications', CERTIFICATIONS),
  ...referential('/sectors', SECTORS),
  ...referential('/skill-categories', CATEGORIES),
  'GET /skills/to-review': {
    json: [{ id: 's4', name: 'Rust', author_name: 'Camille Exemple', author_consultant_id: null }],
  },
  'PUT /skills/category': { status: 204 },
  'PUT /skill-categories/order': { json: CATEGORIES },
  'DELETE /skill-categories/:id': { status: 204 },
}

/** Body of the call the interface sent, if any. */
const bodyOf = (calls: RecordedCall[], method: string, path: string) =>
  calls.find((call) => call.method === method && call.path === path)?.body

/** Opens an action of the menu of an item. */
async function act(page: Page, name: string, action: string): Promise<void> {
  await page.getByRole('button', { name: `Actions sur ${name}`, exact: true }).click()
  await page.getByRole('menuitem', { name: action }).click()
}

test.describe('référentiels', () => {
  test('les RH ouvrent les compétences, avec celles à vérifier en tête', async ({ page }) => {
    await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Référentiels')
    const rows = page.getByRole('region', { name: 'Liste des compétences' }).getByRole('row')
    await expect(rows).toHaveCount(5)
    await expect(rows.nth(1)).toContainText('ReactJS')
    await expect(rows.nth(1)).toContainText('2 consultants')
    await expect(rows.nth(2)).toContainText('Sans catégorie')
    await expect(rows.nth(3)).toContainText('À vérifier')
    await expect(page.getByRole('region', { name: /À vérifier/ })).toContainText('Camille Exemple')

    await page.getByRole('searchbox', { name: 'Rechercher' }).fill('reactjs')
    await expect(rows).toHaveCount(2)
    await page.getByRole('searchbox', { name: 'Rechercher' }).fill('aucune correspondance')
    await expect(page.getByText('Aucun résultat. Élargissez la recherche.')).toBeVisible()
  })

  test('un commercial n’a pas accès aux référentiels', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { 'GET /consultants': { json: [] } },
      '/referentiels/secteurs',
    )

    await expect(page).toHaveURL(/:\d+\/$/)
  })

  test('valide une compétence à vérifier en l’enregistrant', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await page.getByRole('button', { name: 'Vérifier Rust' }).click()
    const window = page.getByRole('dialog', { name: 'Modifier la compétence' })
    await expect(window).toContainText('Créée par Camille Exemple')
    await expectNoA11yViolations(page)
    await window.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Enregistré')).toBeVisible()
    expect(bodyOf(calls, 'PATCH', '/skills/s4')).toEqual({ needs_review: false })
  })

  test('crée une compétence dans une catégorie', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await page.getByRole('button', { name: 'Nouvelle compétence' }).click()
    const window = page.getByRole('dialog', { name: 'Nouvelle compétence' })
    await window.getByLabel('Nom').fill('Kafka')
    await window.getByLabel('Catégorie').selectOption({ label: 'Outils' })
    await window.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Enregistré')).toBeVisible()
    expect(bodyOf(calls, 'POST', '/skills')).toEqual({
      name: 'Kafka',
      kind: 'technical',
      category_id: 'k2',
    })
  })

  test('désactive après confirmation, avec « Annuler »', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await act(page, 'React', 'Désactiver')
    const confirm = page.getByRole('dialog', { name: 'Désactiver cette entrée ?' })
    await expectNoA11yViolations(page)
    await confirm.getByRole('button', { name: 'Désactiver' }).click()

    await expect(page.getByText('n’apparaît plus dans les listes')).toBeVisible()
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect
      .poll(() => calls.filter((call) => call.path === '/skills/s1').map((call) => call.body))
      .toEqual([{ active: false }, { active: true }])
  })

  test('fusionne un doublon et change la catégorie de plusieurs compétences', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await act(page, 'React.js', 'Fusionner avec une autre')
    const merge = page.getByRole('dialog', { name: 'Fusionner la compétence' })
    await expect(merge).toContainText('Une fusion ne se défait pas.')
    await expectNoA11yViolations(page)
    await merge.getByRole('button', { name: 'Fusionner' }).click()
    await expect(page.getByText('Fusion faite')).toBeVisible()
    expect(bodyOf(calls, 'POST', '/skills/s3/merge')).toEqual({ target_id: 's1' })

    await page.getByLabel('Choisir React', { exact: true }).check()
    await page.getByLabel('Choisir React.js').check()
    await page.getByRole('button', { name: 'Changer de catégorie' }).click()
    const assign = page.getByRole('dialog', { name: 'Changer de catégorie' })
    await assign.getByLabel('Nouvelle catégorie').selectOption({ label: 'Outils' })
    await assign.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Catégorie changée')).toBeVisible()
    expect(bodyOf(calls, 'PUT', '/skills/category')).toEqual({
      ids: ['s1', 's3'],
      category_id: 'k2',
    })
  })

  test('ordonne les catégories au clavier et ne supprime que la vide', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/categories')

    await page.getByRole('button', { name: /Déplacer Outils/ }).press('ArrowUp')
    await expect(page.getByText('Ordre enregistré')).toBeVisible()
    expect(bodyOf(calls, 'PUT', '/skill-categories/order')).toEqual({ ids: ['k2', 'k1'] })

    await page.getByRole('button', { name: 'Actions sur Front-end' }).click()
    await expect(page.getByRole('menuitem', { name: 'Supprimer' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await act(page, 'Outils', 'Supprimer')
    const confirm = page.getByRole('dialog', { name: 'Supprimer cette catégorie ?' })
    await expectNoA11yViolations(page)
    await confirm.getByRole('button', { name: 'Supprimer la catégorie' }).click()
    await expect.poll(() => calls.some((call) => call.method === 'DELETE')).toBe(true)
  })

  test('renomme un niveau, sans ajout ni fusion', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/niveaux')

    await expect(page.getByText('Les cinq niveaux sont fixes')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Nouveau/ })).toHaveCount(0)
    await act(page, 'Notions', 'Modifier')
    const window = page.getByRole('dialog', { name: 'Modifier le niveau' })
    await window.getByLabel('Nom', { exact: true }).fill('Découverte')
    await window.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Enregistré')).toBeVisible()
    expect(bodyOf(calls, 'PATCH', '/skill-levels/l1')).toEqual({ label_fr: 'Découverte' })
  })

  test('ajoute une certification et un secteur depuis leur onglet', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/certifications')

    await page.getByRole('button', { name: 'Nouvelle certification' }).click()
    await page.getByLabel('Nom', { exact: true }).fill('PSM I')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Enregistré')).toBeVisible()
    expect(bodyOf(calls, 'POST', '/certifications')).toEqual({
      name: 'PSM I',
      organization: null,
    })

    await page
      .getByRole('navigation', { name: 'Référentiels' })
      .getByRole('link', { name: 'Secteurs' })
      .click()
    await page.getByRole('button', { name: 'Nouveau secteur' }).click()
    await page.getByLabel('Nom', { exact: true }).fill('Banque')
    await page.getByLabel('Nom anglais (facultatif)').fill('Banking')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect
      .poll(() => bodyOf(calls, 'POST', '/sectors'))
      .toEqual({
        name_fr: 'Banque',
        name_en: 'Banking',
      })
  })

  test('tient dans un écran de 320 px de large, le tableau défilant dans son cadre', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await expect(page.getByRole('region', { name: 'Liste des compétences' })).toHaveAttribute(
      'tabindex',
      '0',
    )
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })
})
