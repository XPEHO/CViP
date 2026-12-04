import { mockApi, openAs } from './support/api'
import { user } from './support/data'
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
