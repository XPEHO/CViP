import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import type { MockRoutes, RecordedCall } from './support/api'
import { certification, referentialItem, sector, skill, SKILL_LEVELS, user } from './support/data'

const SKILLS = [
  skill({ id: 's1' }),
  skill({ id: 's2', name: 'ReactJS', merged_into_id: 's1', active: false }),
  skill({ id: 's3', name: 'React.js', category: null }),
  skill({ id: 's4', name: 'Scrum', kind: 'functional', category: 'Méthodes' }),
  skill({ id: 's5', name: 'Cobol', category: null, active: false }),
]

const CERTIFICATIONS = [certification({ id: 'c1' }), certification({ id: 'c2', name: 'AWS SAA' })]

const SECTORS = [
  sector({ id: 'x1' }),
  sector({ id: 'x2', name_fr: 'Energie', name_en: null, merged_into_id: 'x1', active: false }),
]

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
}

/** Body of the call the interface sent, if any. */
const bodyOf = (calls: RecordedCall[], method: string, path: string) =>
  calls.find((call) => call.method === method && call.path === path)?.body

test.describe('référentiels', () => {
  test('les RH ouvrent les référentiels depuis la barre latérale, sur l’onglet des compétences', async ({
    page,
  }) => {
    await openAs(page, user('hr'), { ...ROUTES, 'GET /users': { json: [] } }, '/comptes')

    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: 'Référentiels' })
      .click()

    await expect(page).toHaveURL(/\/referentiels\/competences$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Référentiels')
    await expect(
      page.getByRole('navigation', { name: 'Référentiels' }).getByRole('link', {
        name: 'Compétences',
      }),
    ).toHaveAttribute('aria-current', 'page')
    const rows = page.getByRole('region', { name: 'Liste des compétences' }).getByRole('row')
    // Header row and the four canonical skills; the merged duplicate is a synonym of React.
    await expect(rows).toHaveCount(5)
    await expect(rows.nth(1)).toContainText('React')
    await expect(rows.nth(1)).toContainText('Front-end')
    await expect(rows.nth(1)).toContainText('ReactJS')
    await expect(rows.nth(4)).toContainText('Désactivée')
    await expect(page.getByText('4 compétences')).toBeVisible()
  })

  test('un commercial n’a pas accès aux référentiels', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { 'GET /consultants': { json: [] } },
      '/referentiels/secteurs',
    )

    await expect(page).toHaveURL(/\/consultants$/)
    await expect(
      page
        .getByRole('navigation', { name: 'Navigation principale' })
        .getByRole('link', { name: 'Référentiels' }),
    ).toHaveCount(0)
  })

  test('la recherche porte aussi sur les catégories et les synonymes', async ({ page }) => {
    await openAs(page, user('admin'), ROUTES, '/referentiels/competences')
    const rows = page.getByRole('region', { name: 'Liste des compétences' }).getByRole('row')
    await expect(rows).toHaveCount(5)

    await page.getByLabel('Rechercher').fill('reactjs')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1)).toContainText('React')

    await page.getByLabel('Rechercher').fill('aucune correspondance')
    await expect(page.getByText('Aucun résultat pour cette recherche.')).toBeVisible()
    await expectNoA11yViolations(page)
  })

  test('ajoute une compétence avec sa catégorie', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await page.getByLabel('Nom', { exact: true }).fill('Kafka')
    await page.getByLabel('Type').selectOption({ label: 'Technique' })
    await page.getByLabel('Catégorie (facultative)').fill('Back-end')
    await page.getByRole('button', { name: 'Ajouter' }).click()

    await expect(page.getByRole('status')).toHaveText('« Kafka » est ajoutée au référentiel.')
    expect(bodyOf(calls, 'POST', '/skills')).toEqual({
      name: 'Kafka',
      kind: 'technical',
      category: 'Back-end',
    })
  })

  test('renomme une compétence et change sa catégorie', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await page.getByRole('button', { name: 'Modifier Scrum' }).click()
    await expect(page.getByRole('heading', { name: 'Modifier « Scrum »' })).toBeFocused()
    await expectNoA11yViolations(page)
    await page.getByLabel('Nom', { exact: true }).fill('Scrum Master')
    await page.getByLabel('Catégorie (facultative)').fill('Agilité')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('« Scrum Master » est enregistrée.')
    expect(bodyOf(calls, 'PATCH', '/skills/s4')).toEqual({
      name: 'Scrum Master',
      kind: 'functional',
      category: 'Agilité',
    })
    await expect(page.getByRole('heading', { name: 'Nouvelle compétence' })).toBeVisible()
  })

  test('désactive une compétence', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await page.getByRole('button', { name: 'Désactiver Scrum' }).click()

    await expect(page.getByRole('status')).toHaveText(
      '« Scrum » est désactivée : elle n’est plus proposée à la saisie des CV.',
    )
    expect(bodyOf(calls, 'PATCH', '/skills/s4')).toEqual({ active: false })
  })

  test('fusionne un doublon après confirmation', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await page.getByRole('button', { name: 'Fusionner React.js' }).click()
    await expect(page.getByRole('heading', { name: 'Fusionner « React.js »' })).toBeFocused()
    await page.getByLabel('Compétence à conserver').selectOption({ label: 'React' })
    await page.getByRole('button', { name: 'Fusionner', exact: true }).click()

    const dialog = page.getByRole('dialog', { name: 'Confirmer la fusion ?' })
    await expect(dialog).toContainText('« React.js » citeront « React »')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Fusionner' }).click()

    await expect(page.getByRole('status')).toHaveText('« React.js » est fusionnée dans « React ».')
    expect(bodyOf(calls, 'POST', '/skills/s3/merge')).toEqual({ target_id: 's1' })
  })

  test('affiche le refus du serveur', async ({ page }) => {
    await openAs(
      page,
      user('hr'),
      {
        ...ROUTES,
        'POST /skills': {
          status: 409,
          json: { code: 'SKILL_DUPLICATE', message: 'Cette compétence existe déjà.' },
        },
      },
      '/referentiels/competences',
    )

    await page.getByLabel('Nom', { exact: true }).fill('React')
    await page.getByRole('button', { name: 'Ajouter' }).click()

    await expect(page.getByRole('status')).toHaveText('Cette compétence existe déjà.')
  })

  test('renomme un niveau de l’échelle, sans fusion ni ajout', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/competences')

    await page
      .getByRole('navigation', { name: 'Référentiels' })
      .getByRole('link', { name: 'Niveaux' })
      .click()
    await expect(page).toHaveURL(/\/referentiels\/niveaux$/)
    await expect(page.getByRole('heading', { name: 'Échelle des niveaux' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Fusionner/ })).toHaveCount(0)

    await page.getByRole('button', { name: 'Modifier Notions' }).click()
    await expect(page.getByRole('heading', { name: 'Modifier « Notions »' })).toBeFocused()
    await expectNoA11yViolations(page)
    await page.getByLabel('Nom', { exact: true }).fill('Découverte')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('« Découverte » est enregistré.')
    expect(bodyOf(calls, 'PATCH', '/skill-levels/l1')).toEqual({
      label_fr: 'Découverte',
      label_en: 'Basic knowledge',
    })
  })

  test('fusionne deux certifications en doublon', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/certifications')

    await page.getByRole('button', { name: 'Fusionner AWS SAA' }).click()
    await page.getByLabel('Certification à conserver').selectOption({
      label: 'AWS Solutions Architect',
    })
    await page.getByRole('button', { name: 'Fusionner', exact: true }).click()
    await page
      .getByRole('dialog', { name: 'Confirmer la fusion ?' })
      .getByRole('button', { name: 'Fusionner' })
      .click()

    await expect(page.getByRole('status')).toHaveText(
      '« AWS SAA » est fusionnée dans « AWS Solutions Architect ».',
    )
    expect(bodyOf(calls, 'POST', '/certifications/c2/merge')).toEqual({ target_id: 'c1' })
  })

  test('ajoute un secteur avec son nom anglais', async ({ page }) => {
    const calls = await openAs(page, user('hr'), ROUTES, '/referentiels/secteurs')

    const rows = page.getByRole('region', { name: 'Liste des secteurs' }).getByRole('row')
    await expect(rows.nth(1)).toContainText('Energie')
    await page.getByLabel('Nom', { exact: true }).fill('Banque')
    await page.getByLabel('Nom anglais (facultatif)').fill('Banking')
    await page.getByRole('button', { name: 'Ajouter' }).click()

    await expect(page.getByRole('status')).toHaveText('« Banque » est ajouté au référentiel.')
    expect(bodyOf(calls, 'POST', '/sectors')).toEqual({ name_fr: 'Banque', name_en: 'Banking' })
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
