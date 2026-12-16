import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import { inDays, user, version } from './support/data'
import { BASE_URL } from './support/env'
import { hasAdministrator, issueDeactivatedConsultant, type ConsultantPair } from './support/share'

const CONSULTANTS = [
  {
    id: 'c1',
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: 'Product Owner',
    cv_updated_at: inDays(-120),
    skills: ['Scrum', 'Jira', 'Kanban', 'SAFe', 'UML', 'Confluence', 'Miro'],
  },
  {
    id: 'c2',
    first_name: 'Hugo',
    last_name: 'Test',
    job_title: 'Développeur Java',
    cv_updated_at: inDays(-9),
    skills: ['Java', 'Kafka'],
  },
  {
    id: 'c3',
    first_name: 'Julien',
    last_name: 'Fictif',
    job_title: null,
    cv_updated_at: inDays(-430),
    skills: [],
  },
]

test.describe('liste des consultants', () => {
  test('affiche les consultants, leur intitulé et la fraîcheur de leur CV', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { 'GET /consultants': { json: CONSULTANTS } },
      '/consultants',
    )

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')
    await expect(page.getByText('3 consultants')).toBeVisible()
    const rows = page.getByRole('row')
    await expect(rows).toHaveCount(4)
    await expect(rows.nth(1)).toContainText('Camille Exemple')
    await expect(rows.nth(1)).toContainText('Product Owner')
    await expect(rows.nth(1)).toContainText(/Il y a \d+ mois/)
    await expect(rows.nth(2)).toContainText('Il y a 9 jours')
    await expect(rows.nth(3)).toContainText('—')
  })

  test('ne signale plus un CV ancien que son consultant a confirmé à jour', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { 'GET /consultants': { json: [{ ...CONSULTANTS[2], cv_confirmed_at: inDays(-9) }] } },
      '/consultants',
    )

    const badge = page.getByText('Il y a 9 jours')
    await expect(badge).toHaveClass(/badge--success/)
    await expect(badge).toHaveAttribute('title', /^Confirmé à jour le /)
    await expect(page.getByRole('button', { name: 'Afficher les CV non à jour (0)' })).toBeVisible()
  })

  test('montre les 3 premières compétences dans l’ordre du CV, puis le nombre des autres', async ({
    page,
  }) => {
    await openAs(
      page,
      user('commercial'),
      { 'GET /consultants': { json: CONSULTANTS } },
      '/consultants',
    )

    await expect(page.getByRole('columnheader', { name: 'Compétences' })).toBeVisible()
    const rows = page.getByRole('row')
    await expect(
      rows.nth(1).getByRole('list', { name: 'Compétences' }).getByRole('listitem'),
    ).toHaveText(['Scrum', 'Jira', 'Kanban', /^\+4\s*et 4 autres compétences$/])
    await expect(rows.nth(2).getByRole('listitem')).toHaveText(['Java', 'Kafka'])
    await expect(rows.nth(3).getByRole('list')).toHaveCount(0)
    await expect(rows.nth(3).getByRole('cell').nth(2)).toHaveText('—')
  })

  test('la liste et ses compétences tiennent dans la largeur de l’écran', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        'GET /consultants': {
          json: [{ ...CONSULTANTS[0], skills: ['Kubernetes', 'PostgreSQL', 'Gestion de produit'] }],
        },
      },
      '/consultants',
    )
    await expect(page.getByRole('listitem')).toHaveCount(3)

    // No horizontal scrolling: on a phone, a wider table would hide the last columns.
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)

    // At 320 px (WCAG reflow) the table scrolls in its own frame, which the keyboard can reach.
    await page.setViewportSize({ width: 320, height: 800 })
    const [narrow, narrowContent] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(narrowContent).toBeLessThanOrEqual(narrow!)
    await expect(page.getByRole('region', { name: 'Consultants actifs' })).toHaveAttribute(
      'tabindex',
      '0',
    )
    await expectNoA11yViolations(page)
  })

  test('la recherche envoie le terme saisi au serveur', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        'GET /consultants': ({ query }) => ({
          json: query.get('q') === 'Kafka' ? [CONSULTANTS[1]] : CONSULTANTS,
        }),
      },
      '/consultants',
    )

    await page.getByRole('searchbox', { name: 'Rechercher par nom ou compétence' }).fill('Kafka')
    await page.getByRole('button', { name: 'Rechercher' }).click()

    await expect(page.getByRole('row')).toHaveCount(2)
    await expect(page.getByRole('row').nth(1)).toContainText('Hugo Test')
  })

  test('« Afficher les CV non à jour » ne garde que les CV anciens', async ({ page }) => {
    await openAs(
      page,
      user('manager'),
      { 'GET /consultants': { json: CONSULTANTS } },
      '/consultants',
    )
    const button = page.getByRole('button', { name: 'Afficher les CV non à jour (1)' })

    await button.click()

    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('row')).toHaveCount(2)
    await expect(page.getByRole('row').nth(1)).toContainText('Julien Fictif')

    await button.click()

    await expect(page.getByRole('row')).toHaveCount(4)
  })

  test('une liste vide l’indique', async ({ page }) => {
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')

    await expect(page.getByText('Aucun consultant trouvé.')).toBeVisible()
  })

  test('ouvre les versions d’un consultant', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        'GET /consultants': { json: CONSULTANTS },
        'GET /consultants/c1/cv': { json: { content: version().content, updated_at: inDays(-3) } },
        'GET /consultants/c1/versions': { json: [version({ outdated: true })] },
      },
      '/consultants',
    )

    // The name link: the "Versions" button repeating it is not shown on a phone.
    await page.getByRole('link', { name: 'Camille Exemple', exact: true }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Camille Exemple')
    await expect(page.getByRole('link', { name: 'AO fictif — Client exemple' })).toBeVisible()
    await expect(page.getByText('CV maître modifié depuis')).toBeVisible()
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
    await expect(page.getByRole('row').filter({ hasText: consultants.active })).toBeVisible()
    await expect(page.getByText(consultants.deactivated)).toHaveCount(0)
  })
})
