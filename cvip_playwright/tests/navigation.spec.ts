import { mockApi, openAs } from './support/api'
import { cvContent, inDays, user } from './support/data'
import { expect, expectNoA11yViolations, test } from './support/fixtures'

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
      page.getByRole('banner').getByRole('link', { name: 'CViP, accueil' }),
    ).toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await expect(nav.getByRole('link', { name: 'Consultants' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Comptes' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Mon CV' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Consultants' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('sur ordinateur, le menu montre l’utilisateur, se replie et s’en souvient', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'La barre latérale n’existe que sur ordinateur.')
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')
    const banner = page.getByRole('banner')
    await expect(banner).toContainText('Dominique Fictif')
    await expect(banner).toContainText('Commercial')

    await page.getByRole('button', { name: 'Replier le menu' }).click()

    await expect(banner.getByText('Dominique Fictif')).toBeHidden()
    await expect(page.getByRole('link', { name: 'Consultants' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Déplier le menu' })).toBeVisible()
  })

  test('sur téléphone, les entrées sont en bas et « Tout » ouvre le reste', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'La barre du bas n’existe que sur téléphone.')
    await openAs(
      page,
      user('admin', { roles: ['admin', 'commercial', 'consultant'] }),
      { 'GET /consultants': { json: [] }, 'GET /users': { json: [] } },
      '/consultants',
    )
    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await expect(nav.getByRole('link')).toHaveCount(4)

    await nav.getByRole('button', { name: 'Tout le menu' }).click()

    await expect(page.getByRole('menuitem', { name: 'Mon CV', exact: true })).toBeVisible()
    await expectNoA11yViolations(page)
    await page.getByRole('menuitem', { name: 'Comptes' }).click()
    await expect(page).toHaveURL(/\/comptes$/)
  })

  test('une page courte ne défile pas', async ({ page }) => {
    await openAs(page, user('manager'), { 'GET /consultants': { json: [] } }, '/consultants')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')

    const [content, viewport] = await page.evaluate<number[]>(
      '[document.documentElement.scrollHeight, innerHeight]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })

  test('imprimée en paysage, la page occupe toute la largeur', async ({ page }) => {
    await page.setViewportSize({ width: 1123, height: 794 })
    await openAs(page, user('manager'), { 'GET /consultants': { json: [] } }, '/consultants')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultants')

    await page.emulateMedia({ media: 'print' })

    const box = await page.getByRole('main').boundingBox()
    expect(box!.width).toBeGreaterThan(1000)
  })

  test('dans un menu, une seule action est mise en évidence au survol', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Pas de survol au doigt.')
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')
    await page.getByRole('button', { name: 'Mon compte' }).click()
    const change = page.getByRole('menuitem', { name: 'Changer le mot de passe' })
    const logout = page.getByRole('menuitem', { name: 'Se déconnecter' })
    await expect(page.getByRole('menu')).toBeFocused()

    await logout.hover()

    await expect(logout).toBeFocused()
    await expect(change).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  })

  test('le menu du compte mène au changement de mot de passe', async ({ page }) => {
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')

    await page.getByRole('button', { name: 'Mon compte' }).click()
    await expectNoA11yViolations(page)
    await page.getByRole('menuitem', { name: 'Changer le mot de passe' }).click()

    const window = page.getByRole('dialog', { name: 'Changer le mot de passe' })
    await expect(window.getByLabel('Mot de passe actuel')).toBeFocused()
    await expectNoA11yViolations(page)
    await window.getByRole('button', { name: 'Annuler' }).click()
    await expect(page).toHaveURL(/\/consultants$/)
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
    await nav.getByRole('link', { name: 'Clients et projets' }).click()

    await expect(page).toHaveURL(/\/clients$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clients et projets')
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
    await nav.getByRole('link', { name: 'Clients et projets' }).click()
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
        'GET /sectors': { json: [] },
        'GET /consultants/cities': { json: [] },
      },
      '/mon-cv/profil',
    )
    await page.getByRole('textbox', { name: 'Expertise IA' }).fill('En cours.')
    await page.route(/\/assets\/MySkillsView-[^/]+\.js$/, (route) => route.abort())
    let asked = 0
    page.on('dialog', (dialog) => {
      asked += 1
      void dialog.dismiss()
    })
    const link = page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: 'Compétences' })
    const leave = page.getByRole('button', { name: 'Ne pas enregistrer' })

    await link.click()
    await leave.click()
    await expect.poll(() => asked).toBe(1)

    await link.click()
    await leave.click()
    await expect.poll(() => asked).toBe(2)
    await expect(page.getByRole('textbox', { name: 'Expertise IA' })).toContainText('En cours.')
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

    await page.getByRole('button', { name: 'Mon compte' }).click()
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click()

    await expect(page).toHaveURL(/\/connexion/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Connexion')
    expect(calls.some((call) => call.method === 'POST' && call.path === '/auth/logout')).toBe(true)
  })

  test('même si le serveur est injoignable, la session est oubliée sur cet appareil', async ({
    page,
  }) => {
    await openAs(page, user('commercial'), { 'GET /consultants': { json: [] } }, '/consultants')
    await page.route('**/api/auth/logout', (route) => route.abort())

    await page.getByRole('button', { name: 'Mon compte' }).click()
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click()

    await expect(page).toHaveURL(/\/connexion/)
  })
})
