import { expect, test } from './support/fixtures'
import { openAs } from './support/api'
import { cvContent, inDays, PREVIEW_HTML, user, version } from './support/data'

const RECIPIENT = {
  id: 'r1',
  name: 'Marie Exemple',
  email: 'marie@example.org',
  revoked_at: null,
  views: 3,
  downloads: 1,
  last_viewed_at: inDays(-2),
}

const SHARES = [
  {
    id: 's1',
    expires_at: inDays(20),
    allow_download: true,
    revoked_at: null,
    created_at: inDays(-10),
    recipients: [RECIPIENT],
  },
  {
    id: 's2',
    expires_at: inDays(-5),
    allow_download: false,
    revoked_at: null,
    created_at: inDays(-60),
    recipients: [{ ...RECIPIENT, id: 'r2', name: 'Antoine Demo', email: 'antoine@example.org' }],
  },
]

const ROUTES = {
  'GET /versions/v1': { json: version() },
  'GET /versions/v1/preview': { html: PREVIEW_HTML },
  'GET /versions/v1/shares': { json: SHARES },
}

test.describe('éditeur de version', () => {
  test('affiche le fil d’Ariane, les cartes d’édition et l’aperçu', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Versions de CV')
    const main = page.getByRole('main')
    await expect(main.getByRole('link', { name: 'Consultants' })).toBeVisible()
    await expect(main.getByRole('link', { name: 'Camille Exemple' })).toBeVisible()
    for (const title of ['Version', 'Contenu adapté', 'Présentation']) {
      await expect(page.getByRole('group', { name: title })).toBeVisible()
    }
    await expect(page.getByLabel('Nom de la version')).toHaveValue('AO fictif — Client exemple')
    await expect(page.getByLabel('Statut')).toHaveValue('sent')
    await expect(page.locator('iframe[title="Aperçu de la version"]')).toBeVisible()
  })

  test('tient dans un écran de 320 px de large, sans défilement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')

    await expect(page.getByRole('button', { name: 'Descendre Compétences' })).toBeVisible()
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })

  test('l’aperçu montre le focus quand on y entre au clavier', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chrome', 'la tabulation de WebKit saute les cadres')
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')
    const preview = page.locator('iframe[title="Aperçu de la version"]')
    await expect(preview).toBeVisible()

    await page.getByRole('button', { name: "Descendre Secteurs d'activité" }).focus()
    await page.keyboard.press('Tab')

    await expect(preview).toBeFocused()
    await expect(preview).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('Shift+Tab')
    await expect(preview).toHaveCSS('outline-style', 'none')
  })

  test('signale que le CV maître a changé depuis la version', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'GET /versions/v1': { json: version({ outdated: true }) } },
      '/versions/v1',
    )

    await expect(page.getByText('Le CV maître a changé')).toBeVisible()
  })

  test('masquer une rubrique l’indique et s’enregistre', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'PATCH /versions/v1': ({ body }) => ({ json: version(body as Record<string, unknown>) }),
      },
      '/versions/v1',
    )
    const section = page.getByRole('listitem').filter({ hasText: 'Langues' })
    await expect(section.getByText('Affichée')).toBeVisible()

    await section.getByRole('checkbox', { name: 'Langues' }).uncheck()
    await expect(section.getByText('Masquée')).toBeVisible()
    await page.getByLabel('Nom de la version').fill('AO fictif renommé')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Version enregistrée.')
    const sent = calls.find((call) => call.method === 'PATCH')?.body as {
      name: string
      layout: { hidden: string[] }
    }
    expect(sent.name).toBe('AO fictif renommé')
    expect(sent.layout.hidden).toContain('languages')
  })

  test('déplace une rubrique vers le haut', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')
    const sections = page.getByRole('list').filter({ hasText: 'Profil' }).getByRole('listitem')
    await expect(sections.first()).toContainText('Profil')

    await page.getByRole('button', { name: 'Monter Compétences' }).click()

    await expect(sections.first()).toContainText('Compétences')
  })

  test('adapte le titre, la synthèse, les compétences en avant et l’ordre des expériences', async ({
    page,
  }) => {
    const content = cvContent()
    content.experiences.push({
      ...content.experiences[0]!,
      company: 'Client B',
      title: 'Coach agile',
    })
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /versions/v1': { json: version({ content }) },
        'PATCH /versions/v1': ({ body }) => ({ json: version(body as Record<string, unknown>) }),
      },
      '/versions/v1',
    )
    const adapted = page.getByRole('group', { name: 'Contenu adapté' })

    await adapted.getByLabel('Titre affiché').fill('Product Owner data')
    await adapted.getByLabel('Synthèse').fill('Synthèse **réécrite** pour l’appel d’offres.')
    await adapted.getByRole('checkbox', { name: 'Mettre en avant Kafka' }).check()
    await adapted.getByRole('button', { name: 'Monter l’expérience Coach agile' }).click()
    await expect(adapted.getByRole('checkbox', { name: /—/ }).first()).toHaveAccessibleName(
      'Coach agile — Client B',
    )
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Version enregistrée.')
    const sent = calls.find((call) => call.method === 'PATCH')?.body as {
      content: {
        job_title: string
        summary: string
        skills: { name: string; featured?: boolean }[]
        experiences: { company: string }[]
      }
    }
    expect(sent.content.job_title).toBe('Product Owner data')
    expect(sent.content.summary).toBe('Synthèse **réécrite** pour l’appel d’offres.')
    expect(sent.content.skills.filter((s) => s.featured).map((s) => s.name)).toEqual(['Kafka'])
    expect(sent.content.experiences.map((e) => e.company)).toEqual(['Client B', 'Client A'])
  })

  test('une compétence masquée ne peut pas être mise en avant', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')
    const adapted = page.getByRole('group', { name: 'Contenu adapté' })
    const featured = adapted.getByRole('checkbox', { name: 'Mettre en avant Scrum' })
    await expect(featured).toBeEnabled()

    await adapted.getByRole('checkbox', { name: 'Scrum', exact: true }).uncheck()

    await expect(featured).toBeDisabled()
  })

  test('un autre rôle consulte la version sans pouvoir la modifier', async ({ page }) => {
    await openAs(page, user('manager'), ROUTES, '/versions/v1')

    await expect(page.getByLabel('Nom de la version')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Dupliquer' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Exporter en PDF' })).toBeVisible()
  })
})

test.describe('partage client', () => {
  test('liste les partages avec leur état et leurs destinataires', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')

    await expect(page.getByRole('heading', { name: 'Nouveau partage' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Partages envoyés' })).toBeVisible()
    await expect(page.getByText('Actif', { exact: true })).toBeVisible()
    await expect(page.getByText('Expiré', { exact: true })).toBeVisible()
    await expect(page.getByRole('cell', { name: /Marie Exemple marie@example.org/ })).toBeVisible()
  })

  test('génère les liens et ne montre le mot de passe qu’à la demande', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'POST /versions/v1/shares': {
          json: {
            expires_at: inDays(30),
            recipients: [
              {
                id: 'l1',
                name: 'Marie Exemple',
                email: 'marie@example.org',
                path: '/c/abc',
                password: 'Mot-de-passe-fictif-1',
              },
            ],
          },
        },
      },
      '/versions/v1',
    )

    await page.getByLabel('Nom du destinataire 1').fill('Marie Exemple')
    await page.getByLabel('E-mail du destinataire 1').fill('marie@example.org')
    await page.getByRole('button', { name: 'Générer les liens' }).click()

    const issued = page.getByRole('region', { name: 'Liens générés' })
    await expect(issued).toBeVisible()
    await expect(issued).toContainText('••••••••••••')
    await expect(issued).not.toContainText('Mot-de-passe-fictif-1')

    // The links are announced: the focus moves to them once they appear.
    await expect(issued).toBeFocused()
    const reveal = issued.getByRole('button', { name: /Afficher le mot de passe de Marie Exemple/ })
    await expect(reveal).toHaveAttribute('aria-pressed', 'false')
    await reveal.click()

    await expect(issued).toContainText('Mot-de-passe-fictif-1')
    await expect(reveal).toHaveAttribute('aria-pressed', 'true')
    await reveal.click()
    await expect(issued).not.toContainText('Mot-de-passe-fictif-1')
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      recipients: [{ name: 'Marie Exemple', email: 'marie@example.org' }],
      expires_in_days: 30,
      allow_download: false,
    })
  })

  test('révoque un destinataire', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'POST /share-recipients/:id/revoke': { json: {} } },
      '/versions/v1',
    )

    await page
      .getByRole('row')
      .filter({ hasText: 'Marie Exemple' })
      .getByRole('button', { name: 'Révoquer le lien de Marie Exemple' })
      .click()

    await expect(page.getByRole('status')).toHaveText('Accès révoqué.')
    expect(calls.some((call) => call.path === '/share-recipients/r1/revoke')).toBe(true)
  })
})
