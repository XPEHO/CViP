import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import { inDays, PREVIEW_HTML, share, user, version } from './support/data'

const MASTER = { content: version().content, updated_at: inDays(-3), confirmed_at: null }
const ROUTES = {
  'GET /consultants': { json: [{ id: 'c1' }, { id: 'c2' }] },
  'GET /consultants/:id/cv': { json: { ...MASTER, consultant_active: true } },
  'GET /consultants/:id/versions': {
    json: [
      version({ outdated: true }),
      version({ id: 'v2', name: 'AO fictif — Autre', status: 'draft' }),
    ],
  },
  'GET /consultants/c1/cv/preview': { html: PREVIEW_HTML },
  'GET /shares': { json: { items: [share()], total: 1 } },
  'GET /clients': { json: { items: [{ id: 'cl1', name: 'Enseigne Alpha' }], total: 1 } },
}

test.describe('fiche d’un consultant', () => {
  test('montre ses versions, leurs partages et son profil en bref', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants/c1')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Camille Exemple')
    const sent = page.getByRole('region', { name: 'AO fictif — Client exemple' })
    await expect(sent).toContainText('CV maître modifié depuis')
    await expect(sent).toContainText('Envoyée')
    const draft = page.getByRole('region', { name: 'AO fictif — Autre' })
    await expect(draft).toContainText('Pas encore partagée.')
    await expect(page.getByRole('complementary')).toContainText('12 ans d’expérience')

    await sent.getByRole('button', { name: /1 destinataire, 1 l’a ouvert/ }).click()
    await expect(sent).toContainText('alex@client.example')
    await expect(sent).toContainText('3 consultations')
  })

  test('tient dans un écran de 320 px de large, partages dépliés', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('commercial'), ROUTES, '/consultants/c1')
    await page.getByRole('button', { name: /1 destinataire/ }).click()

    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })

  test('crée une version à partir du CV maître et l’ouvre', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'POST /consultants/c1/versions': { status: 201, json: version({ id: 'v9' }) },
        'GET /versions/v9': { json: version({ id: 'v9' }) },
        'GET /versions/v9/preview': { html: PREVIEW_HTML },
        'GET /versions/v9/shares': { json: [] },
      },
      '/consultants/c1',
    )

    await page.getByRole('button', { name: 'Créer une version' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une version pour Camille Exemple' })
    await dialog.getByLabel('Nom de la version').fill('AO Banque 2027')
    await dialog.getByRole('button', { name: 'Créer et composer' }).click()

    await expect(page).toHaveURL(/\/versions\/v9$/)
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      name: 'AO Banque 2027',
      client_id: null,
    })
  })

  test('renomme une version depuis son menu', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'PATCH /versions/:id': { json: version({ id: 'v2' }) } },
      '/consultants/c1',
    )
    await page.getByRole('button', { name: 'Actions sur AO fictif — Autre' }).click()
    await page.getByRole('menuitem', { name: 'Renommer ou changer de client' }).click()
    const dialog = page.getByRole('dialog', { name: 'Renommer la version' })
    await dialog.getByLabel('Nom').fill('AO Banque 2027')
    await dialog.getByLabel('Client').selectOption('Enseigne Alpha')
    await dialog.getByRole('button', { name: 'Renommer' }).click()

    await expect(page.getByText('Version renommée')).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      name: 'AO Banque 2027',
      client_id: 'cl1',
    })
  })

  test('archive une version depuis son menu, après confirmation', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'PATCH /versions/v1': { json: version({ status: 'archived' }) } },
      '/consultants/c1',
    )

    await page.getByRole('button', { name: 'Actions sur AO fictif — Client exemple' }).click()
    await expectNoA11yViolations(page)
    await page.getByRole('menuitem', { name: 'Archiver' }).click()
    const dialog = page.getByRole('dialog', { name: 'Archiver cette version ?' })
    await expect(dialog).toContainText('Alex Lecteur')
    await dialog.getByRole('button', { name: 'Archiver', exact: true }).click()

    await expect(page.getByText('Version archivée')).toBeVisible()
    expect(calls.find(({ method }) => method === 'PATCH')?.body).toEqual({ status: 'archived' })
  })

  test('passe au consultant suivant, le focus restant sur la flèche', async ({
    page,
    isMobile,
  }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants/c1')

    await page.getByRole('button', { name: 'Consultant suivant' }).click()

    await expect(page).toHaveURL(/\/consultants\/c2$/)
    if (!isMobile)
      await expect(page.getByRole('button', { name: 'Consultant suivant' })).toBeFocused()
  })

  test('un consultant désactivé est signalé et ne reçoit plus de nouvelle version', async ({
    page,
  }) => {
    await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'GET /consultants/:id/cv': { json: { ...MASTER, consultant_active: false } } },
      '/consultants/c1',
    )

    await expect(page.getByText('Consultant désactivé')).toBeVisible()
    await expect(page.getByRole('link', { name: 'AO fictif — Client exemple' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Créer une version' })).toHaveCount(0)
  })

  test('affiche le rendu du CV maître en grand, en un clic', async ({ page }) => {
    await openAs(page, user('commercial'), ROUTES, '/consultants/c1')

    await page.getByRole('button', { name: 'Voir le CV maître' }).click()

    await expect(page.getByRole('dialog', { name: 'CV maître' })).toBeVisible()
    const frame = page.frameLocator('iframe[title="CV maître"]')
    await expect(frame.getByRole('heading', { level: 1 })).toHaveText('Aperçu fictif')
  })

  test('un manager consulte les versions sans rien pouvoir changer', async ({ page }) => {
    await openAs(page, user('manager'), ROUTES, '/consultants/c1')

    await expect(page.getByRole('link', { name: 'AO fictif — Client exemple' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Créer une version' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Actions sur/ })).toHaveCount(0)
  })

  test('une erreur du serveur s’affiche', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /consultants/:id/cv': {
          status: 404,
          json: { code: 'CONSULTANT_NOT_FOUND', message: 'Consultant introuvable.' },
        },
      },
      '/consultants/c1',
    )

    await expect(page.getByRole('main').getByRole('status')).toHaveText('Consultant introuvable.')
  })
})
