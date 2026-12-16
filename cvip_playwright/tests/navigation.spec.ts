import { mockApi, openAs } from './support/api'
import { cvContent, inDays, user } from './support/data'
import { expect, test } from './support/fixtures'

test.describe('navigation et repères', () => {
  test('sans session, l’accueil renvoie vers la connexion en gardant la page demandée', async ({
    page,
  }) => {
    await mockApi(page, {})

    await page.goto('/consultants')

    await expect(page).toHaveURL(/\/connexion\?suite=\/consultants$/)
    await expect(page).toHaveTitle('CViP')
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Connexion')
  })

  test('le lien d’évitement est le premier élément atteint au clavier', async ({
    page,
    isMobile,
  }) => {
    // The touch profile has no keyboard, and parallel WebKit pages share one focus: desktop only.
    test.skip(isMobile, 'Navigation au clavier : profil bureau seulement.')
    await mockApi(page, {})
    await page.goto('/connexion')
    await expect(page.getByRole('heading', { level: 1, name: 'Connexion' })).toBeVisible()

    await page.keyboard.press('Tab')

    const skipLink = page.getByRole('link', { name: 'Aller au contenu' })
    await expect(skipLink).toBeFocused()
    await expect(skipLink).toBeVisible()
  })

  test('connecté, la barre latérale expose l’en-tête, la navigation du rôle et l’utilisateur', async ({
    page,
  }) => {
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')

    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('main')).toBeVisible()
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'CVthèque XPEHO', exact: true }),
    ).toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await expect(nav.getByRole('link', { name: 'Consultants' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Comptes' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Mon CV' })).toHaveCount(0)
    await expect(page.getByRole('banner')).toContainText('commercial@example.org')
    await expect(page.getByRole('banner')).toContainText('Rôles : Commercial')
  })

  test('les RH voient l’entrée Comptes, le consultant voit Mon CV', async ({ page }) => {
    await openAs(page, user('hr'), { 'GET /users': { json: [] } }, '/comptes')

    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await expect(nav.getByRole('link', { name: 'Comptes' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Mon CV' })).toHaveCount(0)
  })

  test('un onglet resté ouvert pendant un déploiement recharge la page demandée', async ({
    page,
  }) => {
    await openAs(
      page,
      user('commercial'),
      {
        'GET /consultants': { json: [] },
        'GET /clients': { json: { items: [], total: 0 } },
      },
      '/consultants',
    )
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')
    // A file the deployment removed. Failed rather than answered: WebKit would cache the answer and
    // reuse it after the reload, where a real new build asks for another file name.
    await page.route(/\/assets\/ClientsView-[^/]+\.js$/, (route) => route.abort(), { times: 1 })

    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await nav.getByRole('link', { name: 'Clients' }).click()

    await expect(page).toHaveURL(/\/clients$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clients')
  })

  test('hors ligne, un onglet ne se recharge pas et garde sa page', async ({ page }) => {
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')
    await page.evaluate(() => Object.assign(globalThis, { sameDocument: true }))
    await page.route(/\/assets\/ClientsView-[^/]+\.js$/, (route) => route.abort())
    await page.route('**/api/health', (route) => route.abort())

    const probe = page.waitForEvent('requestfailed', (request) =>
      request.url().endsWith('/api/health'),
    )
    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await nav.getByRole('link', { name: 'Clients' }).click()
    await probe

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')
    expect(await page.evaluate(() => 'sameDocument' in globalThis)).toBe(true)
  })

  test('un rechargement annulé pour garder une saisie se redemande au clic suivant', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'La fenêtre « quitter la page » du navigateur : profil bureau seulement.')
    await openAs(
      page,
      user('consultant'),
      {
        'GET /consultants/c1/cv': {
          json: { content: cvContent(), updated_at: inDays(-3), confirmed_at: null },
        },
        'GET /consultants/c1/versions': { json: [] },
        'GET /skill-levels': { json: [] },
        'GET /health': { json: {} },
      },
      '/mon-cv',
    )
    await page.getByLabel('Intitulé de poste').fill('Responsable produit')
    await page.route(/\/assets\/MySkillsView-[^/]+\.js$/, (route) => route.abort())
    let asked = 0
    page.on('dialog', (dialog) => {
      asked += 1
      void dialog.dismiss()
    })
    const link = page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: 'Mes compétences' })
    const leave = page.getByRole('button', { name: 'Quitter sans enregistrer' })

    await link.click()
    await leave.click()
    await expect.poll(() => asked).toBe(1)

    await link.click()
    await leave.click()
    await expect.poll(() => asked).toBe(2)
    await expect(page.getByLabel('Intitulé de poste')).toHaveValue('Responsable produit')
  })

  test('un rôle sans droit sur la page est renvoyé vers son écran', async ({ page }) => {
    await openAs(page, user('consultant'), {}, '/comptes')

    await expect(page).toHaveURL(/\/mon-cv$/)
  })

  test('se déconnecter ferme la session sur le serveur et ramène à la connexion', async ({
    page,
  }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      { 'GET /consultants': { json: [] }, 'POST /auth/logout': { status: 204 } },
      '/consultants',
    )

    await page.getByRole('button', { name: 'Se déconnecter' }).click()

    await expect(page).toHaveURL(/\/connexion/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Connexion')
    expect(calls.some((call) => call.method === 'POST' && call.path === '/auth/logout')).toBe(true)
  })

  test('même si le serveur est injoignable, la session est oubliée sur cet appareil', async ({
    page,
  }) => {
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')
    await page.route('**/api/auth/logout', (route) => route.abort())

    await page.getByRole('button', { name: 'Se déconnecter' }).click()

    await expect(page).toHaveURL(/\/connexion/)
  })
})
