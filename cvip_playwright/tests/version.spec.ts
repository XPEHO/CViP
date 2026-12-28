import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import type { MockRoutes } from './support/api'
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

const CLIENT = { id: 'cl1', name: 'Banque Gamma' }

/** Routes of the editor for a version with these values. */
const routesFor = (values: Record<string, unknown> = {}, more: MockRoutes = {}): MockRoutes => {
  const stored = version({ status: 'ready', client: CLIENT, ...values })
  return {
    'GET /versions/v1': { json: stored },
    'GET /versions/v1/preview': { html: PREVIEW_HTML },
    'POST /versions/v1/preview': { html: PREVIEW_HTML },
    'GET /versions/v1/shares': { json: [] },
    'PATCH /versions/v1': ({ body }) => ({
      json: { ...stored, ...(body as Record<string, unknown>) },
    }),
    'GET /clients': { json: { items: [{ id: 'cl2', name: 'Enseigne Alpha' }], total: 1 } },
    'GET /clients/:id': { json: { contacts: [] } },
    'GET /consultants': { json: [] },
    'GET /consultants/c1/versions': { json: [] },
    ...more,
  }
}

/** Opens the editor as a sales person, on a version with these values. */
const openEditor = (page: Page, values?: Record<string, unknown>, more?: MockRoutes) =>
  openAs(page, user('commercial'), routesFor(values, more), '/versions/v1')

/** Shows the CV, which a narrow screen puts behind a tab. */
async function showSheet(page: Page): Promise<void> {
  // The page must be drawn before looking for the tab.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const tab = page.getByRole('button', { name: 'Voir le CV' })
  if (await tab.isVisible()) await tab.click()
}

/** Button that opens a section of the panel. */
const rubric = (page: Page, name: string) =>
  page.getByRole('heading', { level: 2 }).getByRole('button', { name })

/** Runs an action of the « Autres actions » menu. */
async function choose(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Autres actions' }).click()
  await page.getByRole('menuitem', { name, exact: true }).click()
}

test.describe('éditeur de version', () => {
  test('montre la version, son client, ses rubriques et le CV', async ({ page, isMobile }) => {
    await openEditor(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('AO fictif — Client exemple')
    const main = page.getByRole('main')
    // On a phone, the bottom bar replaces the path.
    await expect(main.getByRole('link', { name: 'Camille Exemple' })).toBeVisible({
      visible: !isMobile,
    })
    await expect(main.getByText('pour Banque Gamma', { exact: true })).toBeVisible()
    await expect(main.getByText('Enregistré', { exact: true })).toBeVisible()
    await expect(rubric(page, 'Compétences')).toHaveAttribute('aria-expanded', 'true')
    await expectNoA11yViolations(page)

    await showSheet(page)
    const frame = page.frameLocator('iframe[title="Aperçu de la version"]')
    await expect(frame.getByRole('heading', { name: 'Aperçu fictif' })).toBeVisible()
  })

  test('tient dans un écran de 320 px de large, sans défilement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openEditor(page)

    for (const name of ['Compétences', 'Titre et synthèse', 'Expériences']) {
      if ((await rubric(page, name).getAttribute('aria-expanded')) !== 'true')
        await rubric(page, name).click()
      await expect(rubric(page, name)).toHaveAttribute('aria-expanded', 'true')
      const [viewport, content] = await page.evaluate<number[]>(
        '[innerWidth, document.documentElement.scrollWidth]',
      )
      expect(content).toBeLessThanOrEqual(viewport!)
    }
    await showSheet(page)
    await expect(page.locator('iframe[title="Aperçu de la version"]')).toBeVisible()
  })

  test('cliquer sur le CV ouvre la rubrique et lui donne le focus', async ({ page }) => {
    await openEditor(page)
    await showSheet(page)

    await page.locator('[data-zone="experience"]').click()

    await expect(rubric(page, 'Expériences')).toHaveAttribute('aria-expanded', 'true')
    await expect(rubric(page, 'Expériences')).toBeFocused()
    await expect(rubric(page, 'Compétences')).toHaveAttribute('aria-expanded', 'false')
    await expectNoA11yViolations(page)
  })

  test('donne le focus à la rubrique choisie sur le CV avant l’arrivée du panneau', async ({
    page,
  }) => {
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/VersionPanel*', async (route) => {
      await held
      await route.continue()
    })
    // The page may only be fully loaded once the panel is.
    const opening = openEditor(page)
    await showSheet(page)
    await page.locator('[data-zone="experience"]').click()
    await expect(rubric(page, 'Expériences')).toHaveCount(0)
    release()
    await opening

    await expect(rubric(page, 'Expériences')).toHaveAttribute('aria-expanded', 'true')
    await expect(rubric(page, 'Expériences')).toBeFocused()
  })

  test('réécrit les textes avec les boutons de mise en forme et les enregistre', async ({
    page,
  }) => {
    const calls = await openEditor(page)
    await rubric(page, 'Titre et synthèse').click()
    await page.getByLabel('Titre du CV').fill('Product Owner data')
    const summary = page.getByRole('textbox', { name: 'Synthèse' })
    await summary.fill('Synthèse réécrite')
    await summary.selectText()
    const bold = page.getByRole('button', { name: 'Gras' })
    await bold.click()
    await expect(bold).toHaveAttribute('aria-pressed', 'true')
    await expect(summary.locator('strong')).toHaveText('Synthèse réécrite')
    await expectNoA11yViolations(page)

    await rubric(page, 'Expériences').click()
    await page.getByRole('button', { name: 'Réécrire Client A' }).click()
    const text = page.getByRole('textbox', { name: 'Texte pour cette version' })
    await text.fill('Cadrage du besoin')
    await page.getByRole('button', { name: 'Liste à puces' }).click()
    await rubric(page, 'Secteurs').click()
    await page.getByLabel('Secteurs affichés').fill('Banque, Santé')
    await expect(page.getByText('Modifications non enregistrées')).toBeVisible()
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()

    await expect(page.getByText('Version enregistrée')).toBeVisible()
    await expect(page.getByText('Modifications non enregistrées')).toBeHidden()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
      content: {
        job_title: 'Product Owner data',
        summary: '**Synthèse réécrite**',
        experiences: [{ description: '- Cadrage du besoin' }],
        sectors: ['Banque', 'Santé'],
      },
    })
  })

  test('masque une compétence, puis l’annule depuis le message', async ({ page }) => {
    await openEditor(page)
    const content = cvContent()
    const { name } = content.skills[0]!

    await page.getByRole('button', { name: `${name}, masquer` }).click()
    await expect(page.getByText(`${name} masquée dans cette version`)).toBeVisible()
    await expect(page.getByRole('button', { name: `${name}, afficher` })).toBeFocused()
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Annuler', exact: true }).click()
    await expect(page.getByRole('button', { name: `${name}, masquer` })).toBeVisible()
    await expect(page.getByText('Enregistré', { exact: true })).toBeVisible()
  })

  test('met une catégorie en haut du CV', async ({ page }) => {
    const calls = await openEditor(page)
    await page.getByRole('checkbox', { name: 'En haut du CV, Data' }).check()
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()

    await expect(page.getByText('Version enregistrée')).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
      layout: { featured_categories: ['Data'] },
    })
  })

  test('déplace une rubrique par le menu de sa poignée', async ({ page }) => {
    await openEditor(page)
    const grip = page.getByRole('button', { name: 'Déplacer Expertise IA' })
    await expect(page.getByRole('button', { name: 'Déplacer Titre et synthèse' })).toHaveCount(0)
    const titles = page.getByRole('main').getByRole('heading', { level: 2 })
    await expect(titles.nth(1)).toContainText('Compétences')

    await grip.click()
    await expectNoA11yViolations(page)
    await page.getByRole('menuitem', { name: 'Mettre en premier' }).click()

    await expect(titles.nth(1)).toContainText('Expertise IA')
    await expect(grip).toBeFocused()
  })

  test('déplace une rubrique en la glissant, sans ouvrir le menu', async ({ page }) => {
    await openEditor(page)
    // Closed, so that the rows are close to each other.
    await rubric(page, 'Compétences').click()
    await expect(rubric(page, 'Compétences')).toHaveAttribute('aria-expanded', 'false')
    const grip = page.getByRole('button', { name: 'Déplacer Expériences' })
    const first = page.getByRole('button', { name: 'Déplacer Compétences' })
    const titles = page.getByRole('main').getByRole('heading', { level: 2 })
    const from = (await grip.boundingBox())!
    const target = (await first.boundingBox())!

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + 20, target.y + target.height, { steps: 5 })
    await page.mouse.move(target.x + 20, target.y + 4, { steps: 5 })
    await expect(page.locator('.sort-ghost')).toBeVisible()
    await page.mouse.up()

    await expect(titles.nth(1)).toContainText('Expériences')
    await expect(page.locator('.sort-ghost')).toHaveCount(0)
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('masquer une rubrique l’indique, l’aperçu suit et l’annulation la rend', async ({
    page,
  }) => {
    const calls = await openEditor(page)
    await page.getByRole('checkbox', { name: 'Afficher Secteurs' }).uncheck()

    await expect(rubric(page, 'Secteurs')).toContainText('Masquée')
    await expect
      .poll(() => calls.find(({ method, path }) => method === 'POST' && path.endsWith('/preview')))
      .toMatchObject({ body: { layout: { hidden: ['sectors'] } } })

    await page.getByRole('button', { name: 'Annuler la dernière action' }).click()
    await expect(page.getByRole('checkbox', { name: 'Afficher Secteurs' })).toBeChecked()
    await expect(page.getByRole('button', { name: 'Rétablir' })).toBeEnabled()
  })

  test('prévient quand l’aperçu n’a pas pu suivre', async ({ page }) => {
    await openEditor(page, undefined, {
      'POST /versions/v1/preview': {
        status: 400,
        json: { code: 'VALIDATION_ERROR', message: 'Contenu invalide.' },
      },
    })
    await page.getByRole('checkbox', { name: 'Afficher Secteurs' }).uncheck()
    await expect(page.getByText('Le CV affiché n’est pas à jour')).toBeVisible()
  })

  test('demande avant de quitter avec des modifications', async ({ page }) => {
    await openEditor(page)
    await page.getByRole('checkbox', { name: 'Afficher Secteurs' }).uncheck()
    await page.getByRole('link', { name: 'Consultants' }).filter({ visible: true }).first().click()

    const dialog = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    await expect(dialog).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Enregistrer et quitter' }).click()
    await expect(page).toHaveURL(/\/consultants$/)
  })

  test('renomme la version et change son client', async ({ page }) => {
    const calls = await openEditor(page)
    await choose(page, 'Renommer ou changer de client')
    const dialog = page.getByRole('dialog', { name: 'Renommer la version' })
    await expect(dialog.getByLabel('Nom')).toBeFocused()
    await expectNoA11yViolations(page)

    await dialog.getByLabel('Nom').fill('AO renommé')
    await dialog.getByLabel('Client').selectOption({ label: 'Enseigne Alpha' })
    await dialog.getByRole('button', { name: 'Renommer' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('AO renommé')
    await expect(page.getByRole('button', { name: 'Autres actions' })).toBeFocused()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      name: 'AO renommé',
      client_id: 'cl2',
    })
  })

  test('montre le CV comme le client le verra et se referme avec Échap', async ({ page }) => {
    await openEditor(page)
    await choose(page, 'Voir comme le client')
    const dialog = page.getByRole('dialog', { name: 'Voir comme le client' })
    const frame = dialog.frameLocator('iframe[title="CV vu par le client"]')
    await expect(frame.getByRole('heading', { name: 'Aperçu fictif' })).toBeVisible()
    await expectNoA11yViolations(page)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })
})

test.describe('écarts avec le CV maître', () => {
  const GAPS = [
    {
      section: 'summary',
      entries: [
        {
          id: 'e1',
          kind: 'modified',
          changes: [{ field: 'summary', before: 'Réécrite', after: 'Du **maître**' }],
        },
      ],
    },
    { section: 'skills', entries: [{ id: 'e2', kind: 'added', name: 'Rust' }] },
    { section: 'sectors', entries: [{ id: 'e3', kind: 'removed', name: 'Banque' }] },
  ]
  const MORE: MockRoutes = {
    'GET /versions/v1/diff': { json: { sections: GAPS } },
    'POST /versions/v1/resync': {
      json: { content: cvContent(), layout: version().layout, removed_featured_categories: [] },
    },
  }

  test('la tuile retirée par le dernier écart repris est annoncée', async ({ page }) => {
    await openEditor(
      page,
      { outdated: true },
      {
        ...MORE,
        'POST /versions/v1/resync': {
          json: {
            content: cvContent(),
            layout: version().layout,
            removed_featured_categories: ['Web'],
          },
        },
      },
    )
    await page.getByRole('button', { name: 'Voir les écarts' }).click()
    await page.getByRole('button', { name: 'Reprendre tout' }).click()

    await expect(page.getByText('Cette version est à jour, Web hors du haut du CV')).toBeVisible()
  })

  test('se tranchent un par un, puis s’enregistrent ensemble', async ({ page }) => {
    const calls = await openEditor(page, { outdated: true }, MORE)
    await expect(page.getByText('3 écarts avec cette version')).toBeVisible()
    await page.getByRole('button', { name: 'Voir les écarts' }).click()

    const dialog = page.getByRole('dialog', { name: 'Écarts avec le CV maître' })
    await expect(dialog.getByText('Du maître')).toBeVisible()
    // Each kind is a word, not only a colour.
    for (const kind of ['Modifié', 'Ajouté', 'Retiré'])
      await expect(dialog.getByText(kind, { exact: true })).toBeVisible()
    await expectNoA11yViolations(page)

    await dialog.getByRole('button', { name: 'Reprendre, Synthèse modifiée' }).click()
    await expect(dialog.getByText('Écart repris')).toBeVisible()
    await dialog
      .getByRole('button', { name: 'Garder ma version, Compétence ajoutée, Rust' })
      .click()
    await expect(dialog.getByRole('listitem')).toHaveCount(1)
    await dialog.getByRole('button', { name: /^Garder ma version/ }).click()

    await expect(dialog).toBeHidden()
    await expect(page.getByText('Cette version est à jour')).toBeVisible()
    await expect(page.getByText('Le CV maître a changé')).toBeHidden()
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(page.getByText('Version enregistrée')).toBeVisible()
    expect(calls.find(({ path }) => path.endsWith('/resync'))?.body).toMatchObject({ take: ['e1'] })
    expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
      settled_gaps: ['e1', 'e2', 'e3'],
    })
  })

  test('se gardent tous d’un coup, et « Annuler » les remet à trancher', async ({ page }) => {
    const calls = await openEditor(page, { outdated: true }, MORE)
    await page.getByRole('button', { name: 'Voir les écarts' }).click()
    const dialog = page.getByRole('dialog', { name: 'Écarts avec le CV maître' })
    await dialog.getByRole('button', { name: 'Garder ma version partout' }).click()

    await expect(dialog).toBeHidden()
    await expect(page.getByText('Le CV maître a changé')).toBeHidden()
    await page.getByRole('button', { name: 'Annuler', exact: true }).first().click()
    await expect(page.getByText('3 écarts avec cette version')).toBeVisible()
    expect(calls.some(({ path }) => path.endsWith('/resync'))).toBe(false)
  })

  test('se lisent sur une version envoyée, sans rien pouvoir reprendre', async ({ page }) => {
    await openEditor(page, { outdated: true, status: 'sent' }, MORE)
    await expect(page.getByText('Une copie pourra les reprendre')).toBeVisible()
    await page.getByRole('button', { name: 'Voir les écarts' }).click()

    const dialog = page.getByRole('dialog', { name: 'Écarts avec le CV maître' })
    await expect(dialog.getByText('Du maître')).toBeVisible()
    await expect(dialog.getByRole('button', { name: /Reprendre|Garder/ })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Fermer' }).last().click()
    await expect(page.getByRole('button', { name: 'Voir les écarts' })).toBeFocused()
  })
})

test.describe('partage client', () => {
  test('partage, donne les liens et ne montre le mot de passe qu’à la demande', async ({
    page,
  }) => {
    const calls = await openEditor(page, undefined, {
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
    })
    await page.getByRole('button', { name: 'Partager', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Partager cette version' })
    await expect(
      dialog.getByText('Banque Gamma verra un CV au nom de Camille Exemple'),
    ).toBeVisible()
    await expect(dialog.getByLabel('Nom')).toBeFocused()
    await expectNoA11yViolations(page)
    await dialog.getByLabel('Nom').fill('Marie Exemple')
    await dialog.getByLabel('E-mail').fill('marie@example.org')
    await dialog.getByLabel('Accès ouvert pendant').selectOption('15 jours')
    await dialog.getByRole('button', { name: 'Partager' }).click()

    const issued = page.getByRole('dialog', { name: 'Liens à transmettre' })
    await expect(issued).toContainText('••••••••')
    await expect(issued).not.toContainText('Mot-de-passe-fictif-1')
    const reveal = issued.getByRole('button', { name: 'Afficher le mot de passe de Marie Exemple' })
    await reveal.click()
    await expect(issued).toContainText('Mot-de-passe-fictif-1')
    await expect(reveal).toHaveAttribute('aria-pressed', 'true')
    await expectNoA11yViolations(page)
    await issued.getByRole('button', { name: 'J’ai tout transmis' }).click()

    await expect(page.getByText('Le client voit ce CV tel quel')).toBeVisible()
    await expect(rubric(page, 'Compétences')).toHaveCount(0)
    expect(calls.find(({ path }) => path === '/versions/v1/shares')?.method).toBe('GET')
    expect(
      calls.find(({ method, path }) => method === 'POST' && path.endsWith('/shares'))?.body,
    ).toEqual({
      recipients: [{ name: 'Marie Exemple', email: 'marie@example.org' }],
      expires_in_days: 15,
      allow_download: false,
    })
  })

  test('rattache un client au moment de partager une version qui n’en a pas', async ({ page }) => {
    const calls = await openEditor(
      page,
      { client: null },
      {
        'POST /versions/v1/shares': { json: { expires_at: inDays(30), recipients: [] } },
        'GET /clients/:id': {
          json: {
            contacts: [
              {
                id: 'k1',
                name: 'Alex Contact',
                job_title: null,
                email: 'alex@client.example',
                phone: null,
              },
            ],
          },
        },
      },
    )
    await page.getByRole('button', { name: 'Partager', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Partager cette version' })
    await expect(dialog.getByLabel('Client (facultatif)')).toBeFocused()
    await dialog.getByLabel('Client (facultatif)').selectOption('Enseigne Alpha')
    await expect(dialog.getByText('Enseigne Alpha verra')).toBeVisible()
    await dialog.getByRole('checkbox', { name: /Alex Contact/ }).check()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Partager' }).click()

    await expect(dialog).toBeHidden()
    expect(calls.find(({ method }) => method === 'POST')?.body).toMatchObject({
      recipients: [{ name: 'Alex Contact', email: 'alex@client.example' }],
    })
    expect(calls.find(({ method }) => method === 'PATCH')?.body).toEqual({ client_id: 'cl2' })
  })

  test('retire un accès après confirmation', async ({ page }) => {
    const calls = await openEditor(
      page,
      { status: 'sent' },
      {
        'GET /versions/v1/shares': { json: SHARES },
        'POST /share-recipients/:id/revoke': { json: {} },
      },
    )
    await expect(page.getByText(/Accès ouvert jusqu’au/)).toBeVisible()
    await expect(page.getByText(/Terminé le/)).toBeVisible()
    await expect(page.getByText('3 consultations').first()).toBeVisible()

    await page.getByRole('button', { name: 'Retirer l’accès de Marie Exemple' }).click()
    const dialog = page.getByRole('dialog', { name: 'Retirer cet accès ?' })
    await expect(dialog.getByRole('button', { name: 'Garder l’accès' })).toBeFocused()
    await expectNoA11yViolations(page)
    expect(calls.some(({ path }) => path.endsWith('/revoke'))).toBe(false)
    await dialog.getByRole('button', { name: 'Retirer l’accès' }).click()

    await expect(page.getByText('Accès retiré', { exact: true })).toBeVisible()
    expect(calls.some(({ path }) => path === '/share-recipients/r1/revoke')).toBe(true)
  })
})

test.describe('version envoyée ou archivée', () => {
  test('une version envoyée se lit, et l’aperçu ne s’y clique plus', async ({ page }) => {
    await openEditor(page, { status: 'sent' }, { 'GET /versions/v1/shares': { json: SHARES } })
    await expect(page.getByText('Pour le changer, dupliquez la version.')).toBeVisible()
    for (const name of ['Enregistrer', 'Partager', 'Annuler la dernière action'])
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('checkbox')).toHaveCount(0)
    await expectNoA11yViolations(page)

    await showSheet(page)
    await expect(page.locator('[data-zone="skills"]')).toHaveCSS('pointer-events', 'none')
  })

  test('se duplique sous un nouveau nom, et la copie s’ouvre', async ({ page }) => {
    const calls = await openEditor(
      page,
      { status: 'sent' },
      {
        'POST /versions/v1/duplicate': { json: version({ id: 'v2', status: 'draft' }) },
        'GET /versions/v2': { json: version({ id: 'v2', status: 'draft', name: 'Copie' }) },
        'GET /versions/v2/preview': { html: PREVIEW_HTML },
        'GET /versions/v2/shares': { json: [] },
      },
    )
    await page.getByRole('button', { name: 'Dupliquer pour modifier' }).click()
    const dialog = page.getByRole('dialog', { name: 'Dupliquer la version' })
    await dialog.getByLabel('Nom').fill('Copie')
    await dialog.getByRole('button', { name: 'Dupliquer et modifier' }).click()

    await expect(page).toHaveURL(/\/versions\/v2/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Copie')
    await expect(rubric(page, 'Compétences')).toBeVisible()
    expect(calls.find(({ path }) => path.endsWith('/duplicate'))?.body).toEqual({
      name: 'Copie',
      client_id: 'cl1',
    })
  })

  test('archiver nomme les accès coupés et attend une confirmation', async ({ page }) => {
    const calls = await openEditor(
      page,
      { status: 'sent' },
      { 'GET /versions/v1/shares': { json: SHARES } },
    )
    const archive = page.getByRole('button', { name: 'Archiver', exact: true })
    await archive.click()
    const dialog = page.getByRole('dialog', { name: 'Archiver cette version ?' })
    await expect(dialog).toContainText('est encore ouverte à Marie Exemple.')
    await expectNoA11yViolations(page)
    await page.keyboard.press('Escape')
    await expect(archive).toBeFocused()
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false)

    await archive.click()
    await dialog.getByRole('button', { name: 'Archiver', exact: true }).click()
    await expect(page).toHaveURL(/\/consultants\/c1/)
    await expect(page.getByText('Version archivée', { exact: true })).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({ status: 'archived' })
  })

  test('une version archivée se supprime après confirmation', async ({ page }) => {
    const calls = await openEditor(
      page,
      { status: 'archived' },
      { 'DELETE /versions/v1': { json: {} } },
    )
    await expect(page.getByText('plus personne n’y a accès')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Archiver', exact: true })).toHaveCount(0)
    await choose(page, 'Supprimer définitivement')
    const dialog = page.getByRole('dialog', { name: 'Supprimer définitivement ?' })
    await expect(dialog.getByRole('button', { name: 'Garder la version' })).toBeFocused()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click()

    await expect(page).toHaveURL(/\/consultants\/c1/)
    expect(calls.some((call) => call.method === 'DELETE')).toBe(true)
  })

  for (const status of ['draft', 'sent', 'archived'] as const) {
    test(`la version (${status}) d’un consultant désactivé ne propose aucune écriture`, async ({
      page,
    }) => {
      await openEditor(page, { status, consultant_active: false })

      await expect(page.getByText('Consultant désactivé')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Télécharger le PDF' })).toBeVisible()
      for (const name of ['Enregistrer', 'Partager', 'Dupliquer pour modifier', 'Autres actions'])
        await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
    })
  }

  test('un autre rôle consulte la version sans pouvoir la modifier', async ({ page }) => {
    await openAs(page, user('manager'), routesFor(), '/versions/v1')

    await expect(page.getByText('Vous pouvez lire cette version, pas la modifier.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Télécharger le PDF' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Enregistrer', exact: true })).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('checkbox')).toHaveCount(0)
  })
})
