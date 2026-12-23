import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import { inDays, PREVIEW_HTML, user, version } from './support/data'
import { BASE_URL } from './support/env'
import { hasAdministrator, issueDeactivatedConsultant, type ConsultantPair } from './support/share'

const CONSULTANTS = [
  {
    id: 'c1',
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: 'Product Owner',
    years_of_experience: 12,
    cv_updated_at: inDays(-9),
    cv_confirmed_at: null,
    skills: ['Scrum', 'Jira', 'Kanban', 'SAFe', 'UML', 'Confluence', 'Miro'],
  },
  {
    id: 'c2',
    first_name: 'Hugo',
    last_name: 'Test',
    job_title: 'Développeur Java',
    years_of_experience: 4,
    cv_updated_at: inDays(-9),
    cv_confirmed_at: null,
    skills: ['Java', 'Kafka'],
  },
  {
    id: 'c3',
    first_name: 'Julien',
    last_name: 'Fictif',
    job_title: null,
    years_of_experience: null,
    cv_updated_at: inDays(-430),
    cv_confirmed_at: null,
    skills: [],
  },
]
const ROUTES = {
  'GET /consultants': { json: CONSULTANTS },
  'GET /consultants/:id/versions': {
    json: [version(), version({ id: 'v2', name: 'Autre' }), version({ id: 'v3', name: 'Vieille' })],
  },
  'GET /consultants/c1/cv/preview': { html: PREVIEW_HTML },
  'GET /clients': { json: { items: [{ id: 'cl1', name: 'Enseigne Alpha' }], total: 1 } },
}

test.describe('liste des consultants', () => {
  test('montre le métier, les compétences et le CV à mettre à jour', async ({ page, isMobile }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')
    await expect(page.getByText('3 sur 3')).toBeVisible()
    const list = page.getByRole('list', { name: 'Consultants' })
    await expect(list).toContainText('Product Owner')
    await expect(list.getByText('CV à mettre à jour')).toHaveCount(1)
    if (isMobile) return
    const skills = list.getByRole('list', { name: 'Compétences' }).first()
    await expect(skills.getByRole('listitem')).toHaveText([
      'Scrum',
      'Jira',
      'Kanban',
      'SAFe',
      /^\+3\s*et 3 autres compétences$/,
    ])
  })

  test('cherche pendant la saisie et ne garde que les CV à mettre à jour', async ({ page }) => {
    await openAs(page, user('manager'), ROUTES, '/consultants')
    const search = page.getByRole('searchbox', { name: 'Nom, métier ou compétence' })

    await search.fill('kafka')
    await expect(page.getByText('1 sur 3')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Hugo Test' })).toBeVisible()

    await search.fill('')
    await page.getByRole('checkbox', { name: 'CV à mettre à jour seulement' }).check()
    await expect(page.getByText('1 sur 3')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Julien Fictif' })).toBeVisible()

    await search.fill('personne')
    await expect(page.getByText('Aucun consultant ne correspond.')).toBeVisible()
  })

  test('montre la ville de chacun et filtre par ville', async ({ page }) => {
    const [first, ...others] = CONSULTANTS
    await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /consultants': {
          json: [{ ...first, city: 'Lille' }, ...others.map((c) => ({ ...c, city: 'Nantes' }))],
        },
      },
      '/consultants',
    )

    await page.getByRole('combobox', { name: 'Ville' }).selectOption('Lille')

    await expect(page.getByText('1 sur 3')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Consultants' })).toContainText('· Lille')
  })

  test('tient dans 320 px de large, aperçu ouvert ou non', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('commercial'), ROUTES, '/consultants')
    const widths = () =>
      page.evaluate<number[]>('[innerWidth, document.documentElement.scrollWidth]')
    await expect(page.getByRole('button', { name: 'Camille Exemple' })).toBeVisible()
    const [viewport, content] = await widths()
    expect(content).toBeLessThanOrEqual(viewport!)

    await page.getByRole('button', { name: 'Camille Exemple' }).click()
    await expect(page.getByRole('complementary')).toBeVisible()
    expect((await widths())[1]).toBeLessThanOrEqual(viewport!)
  })

  test('l’aperçu montre le profil et passe d’un consultant à l’autre', async ({
    page,
    isMobile,
  }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants')
    const row = page.getByRole('button', { name: 'Camille Exemple' })
    await row.click()

    const peek = page.getByRole('complementary', { name: 'Aperçu, Camille Exemple' })
    await expect(peek).toContainText('12 ans d’expérience')
    await expect(peek).toContainText('Mis à jour il y a 9 jours')
    await expect(peek.getByRole('link', { name: 'Autre' })).toBeVisible()
    await expect(peek.getByRole('link', { name: 'Vieille' })).toHaveCount(0)
    await expectNoA11yViolations(page)

    await peek.getByRole('button', { name: 'Consultant suivant' }).click()
    await expect(page.getByRole('complementary')).toContainText('Hugo Test')
    if (isMobile) return

    await page.getByRole('button', { name: 'Hugo Test' }).focus()
    await page.keyboard.press('ArrowUp')
    await expect(peek).toBeVisible()
    await expect(row).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('complementary')).toHaveCount(0)
    await expect(row).toBeFocused()
  })

  test('voit le CV maître en grand depuis l’aperçu', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants')
    await page.getByRole('button', { name: 'Camille Exemple' }).click()

    await page.getByRole('button', { name: 'Voir le CV maître' }).click()

    await expect(page.getByRole('dialog', { name: 'CV maître' })).toBeVisible()
  })

  test('crée une version depuis l’aperçu, à partir d’une autre', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'POST /versions/v2/duplicate': { status: 201, json: version({ id: 'v9' }) },
        'GET /versions/v9': { json: version({ id: 'v9', status: 'draft' }) },
        'POST /versions/v9/preview': { html: PREVIEW_HTML },
        'GET /versions/v9/preview': { html: PREVIEW_HTML },
        'GET /versions/v9/shares': { json: [] },
      },
      '/consultants',
    )
    await page.getByRole('button', { name: 'Camille Exemple' }).click()
    await page.getByRole('button', { name: 'Créer une version' }).click()

    const dialog = page.getByRole('dialog', { name: 'Créer une version pour Camille Exemple' })
    await dialog.getByLabel('Nom de la version').fill('AO Banque 2027')
    await dialog.getByLabel('Client').selectOption('Enseigne Alpha')
    await dialog.getByRole('radio', { name: 'Une version existante' }).check()
    await dialog.getByLabel('Version', { exact: true }).selectOption('Autre')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Créer et composer' }).click()

    await expect(page).toHaveURL(/\/versions\/v9$/)
    expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({
      name: 'AO Banque 2027',
      client_id: 'cl1',
    })
  })
})

// The filter is applied by the server: this test reads the list of the real backend, as the E2E administrator.
test.describe('liste des consultants : consultant désactivé', () => {
  test.skip(!hasAdministrator(), 'E2E_ADMIN_EMAIL et E2E_ADMIN_PASSWORD sont requis.')

  let consultants: ConsultantPair
  test.beforeAll(async ({ playwright }) => {
    consultants = await issueDeactivatedConsultant(playwright)
  })

  test('un consultant désactivé n’apparaît plus dans la liste, les autres restent', async ({
    page,
  }) => {
    await page
      .context()
      .addCookies([
        { name: 'cvip_session', value: process.env.E2E_ADMIN_TOKEN ?? '', url: BASE_URL },
      ])
    await page.goto('/consultants')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')
    await expect(page.getByRole('button', { name: consultants.active })).toBeVisible()
    await expect(page.getByText(consultants.deactivated)).toHaveCount(0)
  })
})
