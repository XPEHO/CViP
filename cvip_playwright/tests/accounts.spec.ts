import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes, type RecordedCall } from './support/api'
import { account, inDays, user } from './support/data'

const CONSULTANT = account({
  id: 'a1',
  email: 'camille@example.org',
  first_name: 'Camille',
  last_name: 'Exemple',
  consultant_id: 'c1',
  must_change_password: true,
})
const COMMERCIAL = account({
  id: 'a2',
  email: 'dominique@example.org',
  name: 'Dominique Commerce',
  roles: ['commercial'],
  active: false,
  locked_until: inDays(1),
})

const ROUTES: MockRoutes = { 'GET /users': { json: [CONSULTANT, COMMERCIAL] } }

/** Opens an action of the menu of an account. */
async function act(page: Page, name: string, action: string): Promise<void> {
  await page.getByRole('button', { name: `Actions sur ${name}` }).click()
  await page.getByRole('menuitem', { name: action }).click()
}

/** Body of the call the interface sent, if any. */
const bodyOf = (calls: RecordedCall[], method: string) =>
  calls.find((call) => call.method === method && call.path.startsWith('/users'))?.body

test.describe('comptes', () => {
  test('liste les comptes, qu’on cherche et filtre par rôle', async ({ page }) => {
    await openAs(page, user('admin'), ROUTES, '/comptes')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Comptes')
    const rows = page.getByRole('region', { name: 'Comptes' }).getByRole('row')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText('Camille Exemple')
    await expect(rows.nth(1)).toContainText('Mot de passe provisoire')
    await expect(rows.nth(2)).toContainText('Désactivé')
    await expect(rows.nth(2)).toContainText('Verrouillé')

    await page.getByLabel('Nom ou e-mail').fill('dominique')
    await expect(rows).toHaveCount(2)
    await page.getByLabel('Rôle').selectOption({ label: 'Consultant' })
    await expect(page.getByText('Aucun compte ne correspond.')).toBeVisible()
  })

  test('crée un consultant et montre son mot de passe provisoire une fois', async ({ page }) => {
    const calls = await openAs(
      page,
      user('hr'),
      {
        ...ROUTES,
        'POST /users': ({ body }) => ({
          status: 201,
          json: { ...CONSULTANT, ...(body as object), temporary_password: 'Provisoire-fictif-1' },
        }),
      },
      '/comptes',
    )

    await page.getByRole('button', { name: 'Nouveau compte' }).click()
    const form = page.getByRole('dialog', { name: 'Nouveau compte' })
    await expect(form.getByRole('group', { name: 'Rôles, un au moins' })).toHaveCount(0)
    await expectNoA11yViolations(page)
    await form.getByLabel('Prénom').fill('Camille')
    await form.getByLabel('Nom', { exact: true }).fill('Exemple')
    await form.getByLabel('E-mail').fill('nouveau@example.org')
    await form.getByRole('button', { name: 'Créer le compte' }).click()

    const issued = page.getByRole('dialog', { name: 'Mot de passe provisoire' })
    await expect(issued).toContainText('Provisoire-fictif-1')
    await expectNoA11yViolations(page)
    // Escape would lose a password that cannot be had again.
    await page.keyboard.press('Escape')
    await expect(issued).toBeVisible()
    await issued.getByRole('button', { name: 'J’ai transmis le mot de passe' }).click()
    await expect(issued).toBeHidden()
    expect(bodyOf(calls, 'POST')).toEqual({
      email: 'nouveau@example.org',
      roles: ['consultant'],
      first_name: 'Camille',
      last_name: 'Exemple',
    })
  })

  test('change l’e-mail et les rôles, sans renvoyer le reste', async ({ page }) => {
    const calls = await openAs(
      page,
      user('admin'),
      { ...ROUTES, 'PATCH /users/:id': { json: CONSULTANT } },
      '/comptes',
    )

    await act(page, 'Camille Exemple', 'Modifier')
    const form = page.getByRole('dialog', { name: 'Modifier le compte' })
    await form.getByLabel('E-mail').fill('camille.neuve@example.org')
    await form.getByLabel('Manager').check()
    await form.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Enregistré')).toBeVisible()
    expect(bodyOf(calls, 'PATCH')).toEqual({
      email: 'camille.neuve@example.org',
      roles: ['consultant', 'manager'],
    })
  })

  test('dit dans la fenêtre pourquoi un e-mail est refusé', async ({ page }) => {
    await openAs(
      page,
      user('hr'),
      {
        ...ROUTES,
        'PATCH /users/:id': {
          status: 409,
          json: { code: 'USER_DUPLICATE', message: 'Un compte existe déjà avec cet e-mail.' },
        },
      },
      '/comptes',
    )

    await act(page, 'Camille Exemple', 'Modifier')
    const form = page.getByRole('dialog', { name: 'Modifier le compte' })
    await form.getByLabel('E-mail').fill('pris@example.org')
    await form.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(form.getByRole('alert')).toContainText('existe déjà')
    await expectNoA11yViolations(page)
  })

  test('réinitialise et désactive après confirmation', async ({ page }) => {
    const calls = await openAs(
      page,
      user('hr'),
      {
        ...ROUTES,
        'POST /users/:id/reset-password': {
          json: { ...CONSULTANT, temporary_password: 'Reinit-fictif-1' },
        },
        'PATCH /users/:id': { json: CONSULTANT },
      },
      '/comptes',
    )

    await act(page, 'Camille Exemple', 'Réinitialiser le mot de passe')
    await page
      .getByRole('dialog', { name: 'Réinitialiser le mot de passe ?' })
      .getByRole('button', { name: 'Réinitialiser le mot de passe' })
      .click()
    const issued = page.getByRole('dialog', { name: 'Mot de passe provisoire' })
    await expect(issued).toContainText('Reinit-fictif-1')
    await issued.getByRole('button', { name: 'J’ai transmis le mot de passe' }).click()

    await act(page, 'Camille Exemple', 'Désactiver')
    const confirm = page.getByRole('dialog', { name: 'Désactiver ce compte ?' })
    await expect(confirm).toContainText('30 jours')
    await expectNoA11yViolations(page)
    await confirm.getByRole('button', { name: 'Désactiver' }).click()
    await expect(page.getByText('Compte désactivé')).toBeVisible()
    expect(bodyOf(calls, 'PATCH')).toEqual({ active: false })
  })

  test('les RH ne touchent pas aux comptes qui ne sont pas de consultants', async ({ page }) => {
    await openAs(
      page,
      user('hr'),
      { 'GET /users': { json: [{ ...COMMERCIAL, manageable: false }] } },
      '/comptes',
    )

    await expect(page.getByText('Géré par un administrateur')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Actions sur/ })).toHaveCount(0)
  })

  test('montre les droits de chaque rôle tels que le serveur les donne', async ({ page }) => {
    await openAs(
      page,
      user('hr'),
      {
        ...ROUTES,
        'GET /users/permissions': {
          json: [{ capability: 'writeReferentials', roles: ['hr', 'admin'] }],
        },
      },
      '/comptes',
    )

    await page.getByRole('link', { name: 'Rôles et droits' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rôles et droits')
    const row = page.getByRole('row', { name: /Gérer les référentiels/ })
    await expect(row.getByRole('cell')).toHaveText(['Non', 'Non', 'Non', 'Oui', 'Oui'])
  })

  test('tient dans un écran de 320 px de large, le tableau défilant dans son cadre', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('hr'), ROUTES, '/comptes')

    await expect(page.getByRole('region', { name: 'Comptes' })).toHaveAttribute('tabindex', '0')
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })
})
