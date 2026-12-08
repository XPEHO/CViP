import { expect, test } from './support/fixtures'
import { openAs } from './support/api'
import { account, inDays, user } from './support/data'

const ACCOUNTS = [
  account({ id: 'a1', email: 'consultant1@example.org', must_change_password: true }),
  account({
    id: 'a2',
    email: 'commercial1@example.org',
    roles: ['commercial'],
    active: false,
    locked_until: inDays(1),
  }),
  account({ id: 'a3', email: 'manager1@example.org', roles: ['manager'] }),
]

test.describe('comptes et rôles', () => {
  test('tient dans un écran de 320 px de large, le tableau défilant dans son cadre', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(page, user('hr'), { 'GET /users': { json: ACCOUNTS } }, '/comptes')

    await expect(page.getByRole('region', { name: 'Comptes' })).toHaveAttribute('tabindex', '0')
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })

  test('liste les comptes avec rôle et statut', async ({ page }) => {
    await openAs(page, user('hr'), { 'GET /users': { json: ACCOUNTS } }, '/comptes')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Comptes & rôles')
    const rows = page.getByRole('row')
    await expect(rows).toHaveCount(4)
    await expect(rows.nth(1)).toContainText('consultant1@example.org')
    await expect(rows.nth(1)).toContainText('Actif')
    await expect(rows.nth(1)).toContainText('Mot de passe provisoire')
    await expect(rows.nth(2)).toContainText('Désactivé')
    await expect(rows.nth(2)).toContainText('Verrouillé')
    await expect(rows.nth(3)).toContainText('Manager')
  })

  test('crée un consultant et affiche son mot de passe provisoire une fois', async ({ page }) => {
    let created = false
    const calls = await openAs(
      page,
      user('hr'),
      {
        'GET /users': () => ({ json: created ? ACCOUNTS : [] }),
        'POST /users': ({ body }) => {
          created = true
          return {
            status: 201,
            json: {
              ...ACCOUNTS[0],
              ...(body as object),
              temporary_password: 'Provisoire-fictif-1',
            },
          }
        },
      },
      '/comptes',
    )

    await page.getByLabel('E-mail').fill('nouveau@example.org')
    await page.getByLabel('Prénom').fill('Camille')
    await page.getByLabel('Nom', { exact: true }).fill('Exemple')
    await page.getByRole('button', { name: 'Créer le compte' }).click()

    const issued = page.getByRole('region', { name: 'Mot de passe provisoire' })
    await expect(issued).toContainText('nouveau@example.org')
    await expect(issued).toContainText('Provisoire-fictif-1')
    await expect(page.getByRole('row')).toHaveCount(4)
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      email: 'nouveau@example.org',
      roles: ['consultant'],
      first_name: 'Camille',
      last_name: 'Exemple',
    })
  })

  test('un compte peut cumuler plusieurs rôles', async ({ page }) => {
    const calls = await openAs(
      page,
      user('admin'),
      {
        'GET /users': { json: [] },
        'POST /users': ({ body }) => ({
          status: 201,
          json: { ...ACCOUNTS[0], ...(body as object), temporary_password: 'Provisoire-fictif-2' },
        }),
      },
      '/comptes',
    )
    const roles = page.getByRole('group', { name: 'Rôles' })

    await page.getByLabel('E-mail').fill('cumul@example.org')
    await roles.getByLabel('Commercial').check()
    await roles.getByLabel('RH').check()
    await roles.getByLabel('Consultant').uncheck()
    await page.getByRole('button', { name: 'Créer le compte' }).click()

    await expect(page.getByRole('region', { name: 'Mot de passe provisoire' })).toBeVisible()
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      email: 'cumul@example.org',
      roles: ['commercial', 'hr'],
    })
  })

  test('refuse la création sans aucun rôle', async ({ page }) => {
    await openAs(page, user('admin'), { 'GET /users': { json: [] } }, '/comptes')

    await page.getByLabel('E-mail').fill('sans-role@example.org')
    await page.getByRole('group', { name: 'Rôles' }).getByLabel('Consultant').uncheck()
    await page.getByRole('button', { name: 'Créer le compte' }).click()

    await expect(page.getByText('Choisissez au moins un rôle.')).toBeVisible()
  })

  test('un RH ne gère que les comptes consultant et ne donne aucun rôle', async ({ page }) => {
    const accounts = [
      account({ id: 'a1', email: 'consultant1@example.org' }),
      account({ id: 'a9', email: 'admin1@example.org', roles: ['admin'], manageable: false }),
      account({
        id: 'a2',
        email: 'commercial1@example.org',
        roles: ['commercial'],
        manageable: false,
      }),
    ]
    await openAs(page, user('hr'), { 'GET /users': { json: accounts } }, '/comptes')

    // No role to choose: the form creates a consultant.
    await expect(page.getByRole('heading', { name: 'Nouveau consultant' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Rôles' })).toHaveCount(0)
    const own = page.getByRole('row', { name: /consultant1@example.org/ })
    await expect(own.getByRole('button', { name: /Réinitialiser le mot de passe/ })).toBeVisible()
    await expect(own.getByRole('button', { name: /Désactiver/ })).toBeVisible()
    await expect(own.getByRole('button', { name: /Modifier les rôles/ })).toHaveCount(0)
    for (const email of ['admin1@example.org', 'commercial1@example.org']) {
      const row = page.getByRole('row', { name: new RegExp(email) })
      await expect(row).toContainText('Réservé aux administrateurs')
      await expect(row.getByRole('button')).toHaveCount(0)
    }
  })

  test('un administrateur voit le rôle administrateur et gère tous les comptes', async ({
    page,
  }) => {
    await openAs(
      page,
      user('admin'),
      {
        'GET /users': {
          json: [account({ id: 'a9', email: 'admin1@example.org', roles: ['admin'] })],
        },
      },
      '/comptes',
    )

    await expect(
      page.getByRole('group', { name: 'Rôles' }).getByLabel('Administrateur'),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Modifier les rôles' })).toBeVisible()
  })

  test('modifie les rôles d’un compte', async ({ page }) => {
    const calls = await openAs(
      page,
      user('admin'),
      {
        'GET /users': {
          json: [account({ id: 'a2', email: 'commercial1@example.org', roles: ['commercial'] })],
        },
        'PATCH /users/:id': ({ body }) => ({
          json: account({ id: 'a2', email: 'commercial1@example.org', ...(body as object) }),
        }),
      },
      '/comptes',
    )

    await page.getByRole('button', { name: 'Modifier les rôles' }).click()
    const form = page.getByRole('form', { name: /Rôles de commercial1@example.org/ })
    await form.getByLabel('RH').check()
    await form.getByRole('button', { name: 'Enregistrer les rôles' }).click()

    await expect(page.getByText('Rôles mis à jour.')).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      roles: ['commercial', 'hr'],
    })
  })

  test('renseigne le nom et le téléphone d’un commercial, affichés dans la liste', async ({
    page,
  }) => {
    let commercial = account({ id: 'a2', email: 'commercial1@example.org', roles: ['commercial'] })
    const calls = await openAs(
      page,
      user('admin'),
      {
        'GET /users': () => ({ json: [commercial] }),
        'PATCH /users/:id': ({ body }) => {
          commercial = { ...commercial, ...(body as object) }
          return { json: commercial }
        },
      },
      '/comptes',
    )

    await page
      .getByRole('button', { name: 'Modifier les coordonnées de commercial1@example.org' })
      .click()
    const form = page.getByRole('form', { name: /Coordonnées de commercial1@example.org/ })
    await expect(form.getByRole('heading', { level: 2 })).toBeFocused()
    await form.getByLabel('Nom affiché').fill('Dominique Exemple')
    await form.getByLabel('Téléphone').fill('03 20 00 00 00')
    await form.getByRole('button', { name: 'Enregistrer les coordonnées' }).click()

    await expect(page.getByText('Coordonnées mises à jour.')).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      name: 'Dominique Exemple',
      phone: '03 20 00 00 00',
    })
    await expect(page.getByRole('row', { name: /commercial1@example.org/ })).toContainText(
      'Dominique Exemple · 03 20 00 00 00',
    )
  })

  test('l’éditeur de rôles reçoit le focus à l’ouverture et le rend à la fermeture', async ({
    page,
  }) => {
    await openAs(
      page,
      user('admin'),
      {
        'GET /users': {
          json: [account({ id: 'a2', email: 'commercial1@example.org', roles: ['commercial'] })],
        },
      },
      '/comptes',
    )
    const opener = page.getByRole('button', {
      name: 'Modifier les rôles de commercial1@example.org',
    })

    await opener.click()
    await expect(
      page.getByRole('heading', { name: 'Rôles de commercial1@example.org' }),
    ).toBeFocused()
    await page.getByRole('button', { name: 'Annuler' }).click()

    await expect(opener).toBeFocused()
  })

  test('le mot de passe provisoire reçoit le focus pour être annoncé', async ({ page }) => {
    await openAs(
      page,
      user('admin'),
      {
        'GET /users': { json: ACCOUNTS },
        'POST /users/:id/reset-password': ({ params }) => ({
          json: { ...ACCOUNTS[0], id: params.id, temporary_password: 'Reinit-fictif-2' },
        }),
      },
      '/comptes',
    )

    await page
      .getByRole('button', { name: 'Réinitialiser le mot de passe de manager1@example.org' })
      .click()

    await expect(page.getByRole('region', { name: 'Mot de passe provisoire' })).toBeFocused()
  })

  test('ajouter le rôle consultant demande le prénom et le nom', async ({ page }) => {
    const calls = await openAs(
      page,
      user('admin'),
      {
        'GET /users': {
          json: [account({ id: 'a2', email: 'commercial1@example.org', roles: ['commercial'] })],
        },
        'PATCH /users/:id': { json: account({ id: 'a2', roles: ['commercial', 'consultant'] }) },
      },
      '/comptes',
    )

    await page.getByRole('button', { name: 'Modifier les rôles' }).click()
    const form = page.getByRole('form', { name: /Rôles de commercial1@example.org/ })
    await expect(form.getByLabel('Prénom')).toHaveCount(0)
    await form.getByLabel('Consultant').check()
    await form.getByLabel('Prénom').fill('Ada')
    await form.getByLabel('Nom', { exact: true }).fill('Exemple')
    await form.getByRole('button', { name: 'Enregistrer les rôles' }).click()

    await expect(page.getByText('Rôles mis à jour.')).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      roles: ['commercial', 'consultant'],
      first_name: 'Ada',
      last_name: 'Exemple',
    })
  })

  test('les champs prénom et nom ne concernent que le rôle consultant', async ({ page }) => {
    await openAs(page, user('admin'), { 'GET /users': { json: [] } }, '/comptes')
    await expect(page.getByLabel('Prénom')).toBeVisible()

    await page.getByRole('group', { name: 'Rôles' }).getByLabel('Consultant').uncheck()
    await page.getByRole('group', { name: 'Rôles' }).getByLabel('Commercial').check()

    await expect(page.getByLabel('Prénom')).toHaveCount(0)
    await expect(page.getByLabel('Nom', { exact: true })).toHaveCount(0)
  })

  test('réinitialise le mot de passe d’un compte', async ({ page }) => {
    await openAs(
      page,
      user('admin'),
      {
        'GET /users': { json: ACCOUNTS },
        'POST /users/:id/reset-password': ({ params }) => ({
          json: { ...ACCOUNTS[0], id: params.id, temporary_password: 'Reinit-fictif-1' },
        }),
      },
      '/comptes',
    )

    await page
      .getByRole('row')
      .filter({ hasText: 'manager1@example.org' })
      .getByRole('button', { name: 'Réinitialiser le mot de passe' })
      .click()

    await expect(page.getByRole('region', { name: 'Mot de passe provisoire' })).toContainText(
      'Reinit-fictif-1',
    )
  })

  test('désactive un compte actif', async ({ page }) => {
    const calls = await openAs(
      page,
      user('admin'),
      { 'GET /users': { json: ACCOUNTS }, 'PATCH /users/:id': { json: ACCOUNTS[2] } },
      '/comptes',
    )

    await page
      .getByRole('row')
      .filter({ hasText: 'manager1@example.org' })
      .getByRole('button', { name: 'Désactiver' })
      .click()

    await expect
      .poll(() => calls.find((call) => call.method === 'PATCH')?.body)
      .toEqual({ active: false })
  })

  test('affiche l’erreur du serveur quand la création échoue', async ({ page }) => {
    await openAs(
      page,
      user('hr'),
      {
        'GET /users': { json: [] },
        'POST /users': {
          status: 409,
          json: {
            code: 'REFERENCED_OR_MISSING',
            message: 'Un compte existe déjà avec cet e-mail.',
          },
        },
      },
      '/comptes',
    )

    await page.getByLabel('E-mail').fill('doublon@example.org')
    await page.getByLabel('Prénom').fill('Camille')
    await page.getByLabel('Nom', { exact: true }).fill('Exemple')
    await page.getByRole('button', { name: 'Créer le compte' }).click()

    await expect(page.getByRole('status')).toHaveText('Un compte existe déjà avec cet e-mail.')
  })
})
