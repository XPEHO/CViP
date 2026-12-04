import { expectNoA11yViolations, expect, test } from './support/fixtures'
import { mockApi } from './support/api'
import { cvContent, inDays, user } from './support/data'

test.describe('changement de mot de passe', () => {
  test('la première connexion impose le changement et masque la navigation', async ({ page }) => {
    await mockApi(page, {
      'POST /auth/login': {
        json: { user: user('consultant', { must_change_password: true }) },
      },
    })
    await page.goto('/connexion')

    await page.getByLabel('Adresse e-mail').fill('consultant@example.org')
    await page.getByLabel('Mot de passe').fill('provisoire-de-test')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await expect(page).toHaveURL(/\/mot-de-passe$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Changer mon mot de passe')
    await expect(page.getByText('Première connexion')).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toHaveCount(0)
  })

  test('deux saisies différentes sont refusées sans appeler le serveur', async ({ page }) => {
    const calls = await mockApi(page, {
      'POST /auth/login': {
        json: { user: user('consultant', { must_change_password: true }) },
      },
    })
    await page.goto('/connexion')
    await page.getByLabel('Adresse e-mail').fill('consultant@example.org')
    await page.getByLabel('Mot de passe').fill('provisoire-de-test')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await page.getByLabel('Mot de passe actuel').fill('provisoire-de-test')
    await page.getByLabel('Nouveau mot de passe', { exact: true }).fill('Nouveau-mdp-de-test-1')
    await page.getByLabel('Confirmer le nouveau mot de passe').fill('Autre-mdp-de-test-2')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText(
      'Les deux saisies du nouveau mot de passe sont différentes.',
    )
    expect(calls.some((call) => call.path === '/auth/me/password')).toBe(false)
    await expectNoA11yViolations(page)
  })

  test('un mot de passe trop faible affiche le message du serveur', async ({ page }) => {
    await mockApi(page, {
      'POST /auth/login': {
        json: { user: user('consultant', { must_change_password: true }) },
      },
      'PATCH /auth/me/password': {
        status: 400,
        json: { code: 'WEAK_PASSWORD', message: 'Mot de passe trop faible.' },
      },
    })
    await page.goto('/connexion')
    await page.getByLabel('Adresse e-mail').fill('consultant@example.org')
    await page.getByLabel('Mot de passe').fill('provisoire-de-test')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await page.getByLabel('Mot de passe actuel').fill('provisoire-de-test')
    await page.getByLabel('Nouveau mot de passe', { exact: true }).fill('faible')
    await page.getByLabel('Confirmer le nouveau mot de passe').fill('faible')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('Mot de passe trop faible.')
  })

  test('un changement réussi ouvre l’écran du rôle', async ({ page }) => {
    const signedIn = user('consultant')
    const calls = await mockApi(page, {
      'POST /auth/login': {
        json: { user: user('consultant', { must_change_password: true }) },
      },
      'PATCH /auth/me/password': { json: { user: signedIn } },
      'GET /consultants/c1/cv': { json: { content: cvContent(), updated_at: inDays(-3) } },
    })
    await page.goto('/connexion')
    await page.getByLabel('Adresse e-mail').fill('consultant@example.org')
    await page.getByLabel('Mot de passe').fill('provisoire-de-test')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await page.getByLabel('Mot de passe actuel').fill('provisoire-de-test')
    await page.getByLabel('Nouveau mot de passe', { exact: true }).fill('Nouveau-mdp-de-test-1')
    await page.getByLabel('Confirmer le nouveau mot de passe').fill('Nouveau-mdp-de-test-1')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page).toHaveURL(/\/mon-cv$/)
    expect(calls.find((call) => call.path === '/auth/me/password')?.body).toEqual({
      current_password: 'provisoire-de-test',
      new_password: 'Nouveau-mdp-de-test-1',
    })
  })
})
