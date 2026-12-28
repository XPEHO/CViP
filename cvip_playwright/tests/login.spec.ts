import { expectNoA11yViolations, expect, test } from './support/fixtures'
import { mockApi } from './support/api'
import { cvContent, inDays, user } from './support/data'

test.describe('connexion', () => {
  test('affiche le formulaire, la marque et l’aide à la première connexion', async ({ page }) => {
    await mockApi(page, {})

    await page.goto('/connexion')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Connexion')
    await expect(page.getByRole('img', { name: 'CViP' })).toBeVisible()
    await expect(page.getByText('CVthèque')).toBeVisible()
    await expect(page.getByLabel('Adresse e-mail')).toBeVisible()
    await expect(page.getByLabel('Mot de passe')).toHaveAttribute('type', 'password')
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible()
    await expect(page.getByText('mot de passe provisoire transmis par les RH')).toBeVisible()
    await expect(page.getByRole('banner')).toHaveCount(0)
  })

  test('un consultant arrive sur son accueil après connexion', async ({ page }) => {
    const calls = await mockApi(page, {
      'POST /auth/login': {
        json: { user: user('consultant') },
      },
      'GET /consultants/c1/cv': { json: { content: cvContent(), updated_at: inDays(-3) } },
    })
    await page.goto('/connexion')

    await page.getByLabel('Adresse e-mail').fill('consultant@example.org')
    await page.getByLabel('Mot de passe').fill('mot-de-passe-de-test')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await expect(page).toHaveURL(/:\d+\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour')
    expect(calls.find((call) => call.path === '/auth/login')?.body).toEqual({
      email: 'consultant@example.org',
      password: 'mot-de-passe-de-test',
    })
  })

  test.describe('page d’arrivée des autres rôles', () => {
    for (const role of ['commercial', 'manager', 'hr', 'admin'] as const) {
      test(`le rôle ${role} arrive sur son accueil`, async ({ page }) => {
        await mockApi(page, {
          'POST /auth/login': { json: { user: user(role) } },
        })
        await page.goto('/connexion')

        await page.getByLabel('Adresse e-mail').fill(`${role}@example.org`)
        await page.getByLabel('Mot de passe').fill('mot-de-passe-de-test')
        await page.getByRole('button', { name: 'Se connecter' }).click()

        await expect(page).toHaveURL(/:\d+\/$/)
        await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour')
      })
    }
  })

  test('des identifiants refusés affichent le message du serveur', async ({ page }) => {
    await mockApi(page, {
      'POST /auth/login': {
        status: 401,
        json: { code: 'INVALID_CREDENTIALS', message: 'Identifiants invalides.' },
      },
    })
    await page.goto('/connexion')

    await page.getByLabel('Adresse e-mail').fill('inconnu@example.org')
    await page.getByLabel('Mot de passe').fill('mauvais')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await expect(page.getByRole('status')).toHaveText('Identifiants invalides.')
    await expect(page).toHaveURL(/\/connexion$/)
    await expectNoA11yViolations(page)
  })

  test('des identifiants refusés signalent les deux champs invalides', async ({ page }) => {
    await mockApi(page, {
      'POST /auth/login': {
        status: 401,
        json: { code: 'INVALID_CREDENTIALS', message: 'Identifiants invalides.' },
      },
    })
    await page.goto('/connexion')

    await page.getByLabel('Adresse e-mail').fill('inconnu@example.org')
    await page.getByLabel('Mot de passe').fill('mauvais')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await expect(page.locator('#login-error')).toHaveText('Identifiants invalides.')
    for (const field of ['Adresse e-mail', 'Mot de passe']) {
      await expect(page.getByLabel(field)).toHaveAttribute('aria-invalid', 'true')
      await expect(page.getByLabel(field)).toHaveAttribute('aria-describedby', 'login-error')
    }
  })

  test('trop de tentatives affichent le message du serveur', async ({ page }) => {
    await mockApi(page, {
      'POST /auth/login': {
        status: 429,
        json: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Trop de tentatives de connexion, réessayez plus tard.',
        },
      },
    })
    await page.goto('/connexion')

    await page.getByLabel('Adresse e-mail').fill('verrouille@example.org')
    await page.getByLabel('Mot de passe').fill('mauvais')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await expect(page.getByRole('status')).toHaveText(
      'Trop de tentatives de connexion, réessayez plus tard.',
    )
  })

  test('un serveur injoignable est signalé', async ({ page }) => {
    await page.route('**/api/auth/login', (route) => route.abort())
    await page.goto('/connexion')

    await page.getByLabel('Adresse e-mail').fill('collaborateur@example.org')
    await page.getByLabel('Mot de passe').fill('mot-de-passe-de-test')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await expect(page.getByRole('status')).toHaveText('Le serveur est injoignable.')
  })
})
