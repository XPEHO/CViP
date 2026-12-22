import { expect, expectNoA11yViolations, test } from './support/fixtures'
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
  'GET /versions/v1': { json: version({ status: 'ready' }) },
  'GET /versions/v1/preview': { html: PREVIEW_HTML },
  'POST /versions/v1/preview': { html: PREVIEW_HTML },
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
    await expect(page.getByLabel('Statut')).toHaveValue('ready')
    await expect(page.locator('iframe[title="Aperçu de la version"]')).toBeVisible()
  })

  test('tient dans un écran de 320 px de large, sans défilement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')

    await expect(page.getByRole('button', { name: 'Déplacer Compétences' })).toBeVisible()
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

    // The refresh button sits right before the preview in the tab order.
    await page.getByRole('button', { name: 'Actualiser l’aperçu' }).focus()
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

  test('resynchronise la version avec le CV maître après confirmation', async ({ page }) => {
    // Only a version not sent yet is resynchronized; the fictitious version is sent by default.
    // The referential gave Kafka its category after the version was made.
    const master = cvContent()
    const content = {
      ...master,
      skills: master.skills.map((skill) =>
        skill.name === 'Kafka' ? { ...skill, category: null } : skill,
      ),
    }
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /versions/v1': { json: version({ content, outdated: true, status: 'ready' }) },
        'POST /versions/v1/resync': {
          json: {
            ...version({ outdated: false, status: 'ready' }),
            removed_featured_categories: [],
          },
        },
      },
      '/versions/v1',
    )
    await expect(
      page.getByText('« Reporter dans cette version » reprend ses changements'),
    ).toBeVisible()
    const categories = page.getByRole('list', { name: 'Catégories mises en avant' })
    await expect(categories.getByRole('checkbox')).toHaveCount(1)

    await page.getByRole('button', { name: 'Reporter dans cette version', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Reporter les écarts dans cette version ?' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Elle garde vos choix')
    await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused()
    await expectNoA11yViolations(page)
    await dialog
      .getByRole('checkbox', {
        name: 'Reprendre aussi le titre, la synthèse et l’expertise IA du CV maître',
      })
      .check()
    await dialog.getByRole('button', { name: 'Reporter dans cette version' }).click()

    await expect(page.getByRole('status')).toHaveText('Version resynchronisée avec le CV maître.')
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Le CV maître a changé')).toBeHidden()
    await expect(categories.getByRole('checkbox', { name: 'Data' })).toBeVisible()
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ include_texts: true })
  })

  test('les écarts avec le CV maître se lisent dans les champs de la version', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /versions/v1': { json: version({ outdated: true, status: 'ready' }) },
        'GET /versions/v1/diff': {
          json: {
            sections: [
              {
                section: 'summary',
                entries: [
                  {
                    kind: 'modified',
                    name: 'summary',
                    changes: [{ field: 'summary', before: 'Réécrite', after: 'Du maître' }],
                  },
                ],
              },
              { section: 'skills', entries: [{ kind: 'added', name: 'Rust' }] },
              { section: 'sectors', entries: [{ kind: 'removed', name: 'Banque' }] },
            ],
          },
        },
      },
      '/versions/v1',
    )

    // The differences are hidden until asked for.
    await expect(page.getByText('Modifié dans le CV maître')).toBeHidden()
    await page.getByRole('button', { name: 'Afficher les écarts' }).click()

    // Each kind is a word and a sign, not only a colour.
    await expect(page.getByText('Modifié dans le CV maître')).toBeVisible()
    await expect(page.getByText('Du maître')).toBeVisible()
    await expect(page.getByText('Repris seulement si la case')).toBeVisible()
    const skills = page.getByRole('list', { name: 'Compétences affichées' })
    await expect(skills.getByText('Rust')).toBeVisible()
    await expect(skills.getByText('Ajouté au CV maître')).toBeVisible()
    // A section the editor does not edit is drawn under its row of the section list.
    const sectors = page.getByRole('listitem').filter({ hasText: /Secteurs d.activité/ })
    await expect(sectors.getByText('Banque')).toBeVisible()
    await expect(sectors.getByText('Supprimé du CV maître')).toBeVisible()
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Masquer les écarts' }).click()

    await expect(page.getByText('Modifié dans le CV maître')).toBeHidden()
    await expect(skills.getByText('Rust')).toBeHidden()
    await expect(sectors.getByText('Banque')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Afficher les écarts' })).toBeVisible()
  })

  test('une version envoyée ne se resynchronise pas : la duplication est proposée', async ({
    page,
  }) => {
    await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'GET /versions/v1': { json: version({ outdated: true, status: 'sent' }) } },
      '/versions/v1',
    )

    await expect(page.getByText('Le CV maître a changé')).toBeVisible()
    await expect(page.getByText(/dupliquez-la pour envoyer une version à jour/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reporter dans cette version' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Dupliquer' })).toBeVisible()
  })

  test('nomme les catégories retirées des tuiles par la resynchronisation', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /versions/v1': { json: version({ status: 'draft', outdated: true }) },
        'POST /versions/v1/resync': {
          json: {
            ...version({ status: 'draft' }),
            removed_featured_categories: ['DevOps', 'Cloud'],
          },
        },
      },
      '/versions/v1',
    )

    await page.getByRole('button', { name: 'Reporter dans cette version', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Reporter dans cette version' })
      .click()

    await expect(page.getByRole('status')).toHaveText(
      'Version resynchronisée avec le CV maître. Catégories retirées des tuiles : DevOps, Cloud.',
    )
  })

  test('annuler la resynchronisation avec Échap ne change rien et rend le focus', async ({
    page,
  }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /versions/v1': { json: version({ status: 'draft', outdated: true }) },
      },
      '/versions/v1',
    )
    const open = page.getByRole('button', { name: 'Reporter dans cette version', exact: true })

    await open.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')

    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(open).toBeFocused()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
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
    const section = page.getByRole('listitem').filter({ hasText: 'Secteurs d’activité' })
    await expect(section.getByText('Affichée')).toBeVisible()

    await section.getByRole('checkbox', { name: 'Secteurs d’activité' }).uncheck()
    await expect(section.getByText('Masquée')).toBeVisible()
    await page.getByLabel('Nom de la version').fill('AO fictif renommé')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Version enregistrée.')
    const sent = calls.find((call) => call.method === 'PATCH')?.body as {
      name: string
      layout: { hidden: string[] }
    }
    expect(sent.name).toBe('AO fictif renommé')
    expect(sent.layout.hidden).toContain('sectors')
  })

  test('explique d’où viennent les catégories quand aucune compétence n’en a', async ({ page }) => {
    const master = cvContent()
    const content = {
      ...master,
      skills: master.skills.map((skill) => ({ ...skill, category: null })),
    }
    await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'GET /versions/v1': { json: version({ content, status: 'ready' }) } },
      '/versions/v1',
    )

    await expect(page.getByText('Catégories mises en avant')).toBeVisible()
    await expect(page.getByText(/viennent du référentiel de compétences/)).toBeVisible()
    await expect(page.getByText(/à chaque resynchronisation avec le CV maître/)).toBeVisible()
    await expect(page.getByRole('list', { name: 'Catégories mises en avant' })).toHaveCount(0)
  })

  test('choisit les catégories de compétences en tuiles et adapte l’expertise IA', async ({
    page,
  }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'PATCH /versions/v1': ({ body }) => ({ json: version(body as Record<string, unknown>) }),
      },
      '/versions/v1',
    )
    const categories = page.getByRole('list', { name: 'Catégories mises en avant' })
    await expect(categories.getByRole('checkbox')).toHaveCount(2)

    await categories.getByRole('checkbox', { name: 'Data' }).check()
    await page
      .getByRole('textbox', { name: 'Expertise IA' })
      .fill('Génération de tests assistée par IA.')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Version enregistrée.')
    const sent = calls.find((call) => call.method === 'PATCH')?.body as {
      content: { ai_expertise: string }
      layout: { featured_categories: string[] }
    }
    expect(sent.layout.featured_categories).toEqual(['Data'])
    expect(sent.content.ai_expertise).toBe('Génération de tests assistée par IA.')
  })

  test('déplace une rubrique par le menu de sa poignée, le profil restant en tête', async ({
    page,
  }) => {
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')
    const sections = page
      .getByRole('list')
      .filter({ has: page.getByRole('button', { name: 'Déplacer Expertise IA' }) })
      .getByRole('listitem')
    await expect(sections.first()).toContainText('Compétences')
    await expect(page.getByRole('button', { name: 'Déplacer Profil' })).toHaveCount(0)

    const grip = page.getByRole('button', { name: 'Déplacer Expertise IA' })
    await grip.click()
    await expectNoA11yViolations(page)
    await page.getByRole('menuitem', { name: 'Mettre en premier' }).click()

    await expect(sections.first()).toContainText('Expertise IA')
    await expect(page.getByText('Déplacé en position 1 sur')).toBeAttached()
    await expect(grip).toBeFocused()
  })

  test('déplace une rubrique en la glissant, sans ouvrir le menu', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')
    const grip = page.getByRole('button', { name: 'Déplacer Expertise IA' })
    const sections = page.getByRole('list').filter({ has: grip }).getByRole('listitem')
    await sections.first().scrollIntoViewIfNeeded()
    await grip.scrollIntoViewIfNeeded()
    const from = (await grip.boundingBox())!
    const target = (await sections.first().boundingBox())!

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + 40, target.y + target.height, { steps: 5 })
    await page.mouse.move(target.x + 40, target.y + 4, { steps: 5 })
    await expect(page.locator('.sort-ghost')).toBeVisible()
    await page.mouse.up()

    await expect(sections.first()).toContainText('Expertise IA')
    await expect(page.locator('.sort-ghost')).toHaveCount(0)
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('les rubriques d’une version envoyée ne se glissent plus', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'GET /versions/v1': { json: version({ status: 'sent' }) } },
      '/versions/v1',
    )
    const grip = page.getByRole('button', { name: 'Déplacer Expertise IA' })
    const sections = page.getByRole('list').filter({ has: grip }).getByRole('listitem')
    await expect(grip).toBeDisabled()
    await grip.scrollIntoViewIfNeeded()
    const from = (await grip.boundingBox())!

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(from.x + 40, from.y - 60, { steps: 5 })
    await expect(page.locator('.sort-ghost')).toHaveCount(0)
    await page.mouse.up()

    await expect(sections.first()).toContainText('Compétences')
  })

  test('prévisualise la version en grand et la referme avec Échap', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/versions/v1')
    const large = page.locator('iframe[title="Aperçu de la version en grand"]')

    await page.getByRole('button', { name: 'Prévisualiser en HTML' }).click()
    await expect(page.getByRole('dialog', { name: 'Aperçu de la version en grand' })).toBeVisible()
    await expect(large).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(large).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Prévisualiser en HTML' })).toBeFocused()

    // Left open, so that the accessibility check of the fixture covers the dialog too.
    await page.getByRole('button', { name: 'Prévisualiser en HTML' }).click()
    await expect(page.getByRole('button', { name: 'Fermer l’aperçu' })).toBeVisible()
  })

  test('l’aperçu montre les modifications non enregistrées et le dit', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'POST /versions/v1/preview': { html: '<html><body><p>Brouillon rendu</p></body></html>' },
      },
      '/versions/v1',
    )
    await expect(page.getByText('Aperçu non enregistré')).toHaveCount(0)

    await page.getByLabel('Titre affiché').fill('Titre en cours de saisie')
    await page.getByRole('button', { name: 'Actualiser l’aperçu' }).click()

    const note = page.getByText('Aperçu non enregistré')
    await expect(note).toBeVisible()
    await expect(note).toContainText('Enregistrer')
    const sent = calls.find((call) => call.method === 'POST')?.body as {
      content: { job_title: string }
    }
    expect(sent.content.job_title).toBe('Titre en cours de saisie')
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false)
    await expectNoA11yViolations(page)
  })

  test('une erreur de l’aperçu s’affiche sans casser la page', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'POST /versions/v1/preview': {
          status: 400,
          json: { code: 'VALIDATION_ERROR', message: 'Contenu invalide.' },
        },
      },
      '/versions/v1',
    )

    await page.getByRole('button', { name: 'Actualiser l’aperçu' }).click()

    await expect(page.getByRole('status')).toHaveText('Contenu invalide.')
    await expect(page.locator('iframe[title="Aperçu de la version"]')).toBeVisible()
    await expect(page.getByText('Aperçu non enregistré')).toHaveCount(0)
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
        'GET /versions/v1': { json: version({ content, status: 'ready' }) },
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
    await expect(page.getByRole('button', { name: 'Reporter dans cette version' })).toHaveCount(0)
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

test.describe('version envoyée ou archivée', () => {
  /** Routes of the editor for a version in the given status. */
  const routesFor = (status: 'sent' | 'archived') => ({
    ...ROUTES,
    'GET /versions/v1': { json: version({ status }) },
  })

  test('une version envoyée est en lecture seule, sauf son nom et son statut', async ({ page }) => {
    await openAs(page, user('commercial'), routesFor('sent'), '/versions/v1')

    await expect(page.getByText('Version envoyée', { exact: false }).first()).toBeVisible()
    await expect(page.getByLabel('Titre affiché')).toBeDisabled()
    await expect(page.getByLabel('Synthèse', { exact: true })).toBeDisabled()
    await expect(page.getByLabel('Anonymiser (initiales, sans photo)')).toBeDisabled()
    await expect(page.getByLabel('Nom de la version')).toBeEnabled()
    const status = page.getByLabel('Statut')
    await expect(status).toBeEnabled()
    await expect(status.getByRole('option')).toHaveText(['Envoyée', 'Archivée'])
    await expect(page.getByRole('button', { name: 'Dupliquer' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reporter dans cette version' })).toHaveCount(0)
    // Sharing to other recipients stays possible.
    await expect(page.getByRole('button', { name: 'Générer les liens' })).toBeVisible()
    await expectNoA11yViolations(page)
  })

  test('une version envoyée enregistre son nom sans renvoyer son contenu', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...routesFor('sent'),
        'PATCH /versions/v1': { json: version({ status: 'sent', name: 'AO renommé' }) },
      },
      '/versions/v1',
    )

    await page.getByLabel('Nom de la version').fill('AO renommé')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Version enregistrée.')
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      name: 'AO renommé',
      status: 'sent',
    })
  })

  test('archiver demande une confirmation qui prévient que les liens seront coupés', async ({
    page,
  }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...routesFor('sent'),
        'PATCH /versions/v1': { json: version({ status: 'archived' }) },
      },
      '/versions/v1',
    )
    await page.getByLabel('Statut').selectOption('archived')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    const dialog = page.getByRole('dialog', { name: 'Archiver cette version ?' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('1 lien actif sera coupé')
    await expect(dialog).toContainText('Ce CV n’est plus disponible')
    await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused()
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false)
    await expectNoA11yViolations(page)

    await dialog.getByRole('button', { name: 'Archiver' }).click()

    await expect(page.getByRole('status')).toHaveText('Version archivée : ses liens sont coupés.')
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      name: 'AO fictif — Client exemple',
      status: 'archived',
    })
    await expect(page.getByLabel('Statut')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Générer les liens' })).toHaveCount(0)
  })

  test('annuler l’archivage avec Échap ne change rien et rend le focus', async ({ page }) => {
    const calls = await openAs(page, user('commercial'), routesFor('sent'), '/versions/v1')
    await page.getByLabel('Statut').selectOption('archived')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Archiver cette version ?' })
    await expect(dialog).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(dialog).toBeHidden()
    await expect(page.getByLabel('Statut')).toHaveValue('sent')
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false)
  })

  test('une version archivée ne se modifie que par son nom et ne se partage plus', async ({
    page,
  }) => {
    await openAs(page, user('commercial'), routesFor('archived'), '/versions/v1')

    await expect(page.getByText('Version archivée', { exact: false }).first()).toBeVisible()
    await expect(page.getByLabel('Nom de la version')).toBeEnabled()
    await expect(page.getByLabel('Statut')).toBeDisabled()
    await expect(page.getByLabel('Titre affiché')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Dupliquer' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Générer les liens' })).toHaveCount(0)
    await expect(page.getByText('elle ne se partage plus', { exact: false }).first()).toBeVisible()
    await expectNoA11yViolations(page)
  })

  for (const status of ['draft', 'sent', 'archived'] as const) {
    test(`la version (${status}) d’un consultant désactivé le dit et ne propose aucune écriture`, async ({
      page,
    }) => {
      await openAs(
        page,
        user('commercial'),
        {
          ...ROUTES,
          'GET /versions/v1': {
            json: version({ status, outdated: true, consultant_active: false }),
          },
          'GET /versions/v1/shares': { json: [] },
        },
        '/versions/v1',
      )

      await expect(page.getByText('Consultant désactivé')).toBeVisible()
      await expect(page.getByText(/dupliquez-la/i)).toHaveCount(0)
      for (const name of [
        'Dupliquer',
        'Reporter dans cette version',
        'Enregistrer',
        'Générer les liens',
      ]) {
        await expect(page.getByRole('button', { name })).toHaveCount(0)
      }
      for (const label of ['Nom de la version', 'Statut', 'Titre affiché']) {
        await expect(page.getByLabel(label, { exact: true })).toBeDisabled()
      }
      await expect(page.getByLabel('Anonymiser (initiales, sans photo)')).toBeDisabled()
      await expect(page.getByText('Le consultant est désactivé')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Exporter en PDF' })).toBeVisible()
      await expectNoA11yViolations(page)
    })
  }

  test('un brouillon enregistre toujours son contenu', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /versions/v1': { json: version({ status: 'draft' }) },
        'PATCH /versions/v1': { json: version({ status: 'draft' }) },
      },
      '/versions/v1',
    )

    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Version enregistrée.')
    const body = calls.find((call) => call.method === 'PATCH')?.body as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['content', 'layout', 'name', 'status'])
  })
})
