import type { Page } from '@playwright/test'
import { expectNoA11yViolations, expect, test } from './support/fixtures'
import { mockApi, type MockRoutes } from './support/api'
import { cvContent, inDays, user } from './support/data'

/** Signs in with a temporary password, on the given simulated API. */
async function firstLogin(page: Page, routes: MockRoutes = {}) {
  const calls = await mockApi(page, {
    'POST /auth/login': { json: { user: user('consultant', { must_change_password: true }) } },
    ...routes,
  })
  await page.goto('/connexion')
  await page.getByLabel('Adresse e-mail').fill('consultant@example.org')
  await page.getByLabel('Mot de passe').fill('provisoire-de-test')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  return calls
}

test.describe('changement de mot de passe', () => {
  test('la première connexion impose une fenêtre qui ne se ferme pas', async ({ page }) => {
    await firstLogin(page)

    const window = page.getByRole('dialog', { name: 'Changer le mot de passe' })
    await expect(window).toContainText('Première connexion')
    await page.keyboard.press('Escape')
    await expect(window).toBeVisible()
    await expect(window.getByRole('button', { name: 'Fermer' })).toHaveCount(0)
    await expect(window.getByRole('button', { name: 'Se déconnecter' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toHaveCount(0)
    await expectNoA11yViolations(page)
  })

  test('un mot de passe trop faible affiche le message du serveur', async ({ page }) => {
    await firstLogin(page, {
      'PATCH /auth/me/password': {
        status: 400,
        json: { code: 'WEAK_PASSWORD', message: 'Mot de passe trop faible.' },
      },
    })

    await page.getByLabel('Mot de passe actuel').fill('provisoire-de-test')
    await page.getByLabel('Nouveau mot de passe').fill('faible')
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click()

    await expect(page.getByRole('alert')).toHaveText('Mot de passe trop faible.')
  })

  test('un changement réussi ouvre l’écran du rôle', async ({ page }) => {
    const calls = await firstLogin(page, {
      'PATCH /auth/me/password': { json: { user: user('consultant') } },
      'GET /consultants/c1/cv': { json: { content: cvContent(), updated_at: inDays(-3) } },
    })

    await page.getByLabel('Mot de passe actuel').fill('provisoire-de-test')
    await page.getByLabel('Nouveau mot de passe').fill('Nouveau-mdp-de-test-1')
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click()

    await expect(page).toHaveURL(/\/mon-cv$/)
    expect(calls.find((call) => call.path === '/auth/me/password')?.body).toEqual({
      current_password: 'provisoire-de-test',
      new_password: 'Nouveau-mdp-de-test-1',
    })
  })
})
