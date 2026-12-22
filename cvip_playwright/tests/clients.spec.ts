import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import type { MockContext, MockRoutes } from './support/api'
import { sector, user } from './support/data'

const SECTORS = [
  sector({ id: 's1', name_fr: 'Banque et assurance' }),
  sector({ id: 's2', name_fr: 'Énergie' }),
]
const OWNERS = [
  { id: 'u-commercial', name: 'Sophie Exemple' },
  { id: 'u2', name: 'Alex Fictif' },
]

/** Fictitious client sheet with two contacts. */
const sheet = (values: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Banque Ouest',
  siret: '12345678900012',
  sector_id: 's1',
  sector_name: 'Banque et assurance',
  address: '1 rue Exemple',
  postal_code: '44000',
  city: 'Nantes',
  country: 'France',
  email_domain: 'banque-ouest.example',
  citation_rule: 'citable',
  anonymized_label: null,
  owner_id: 'u-commercial',
  owner_name: 'Sophie Exemple',
  archived_at: null,
  created_at: '2024-03-01T00:00:00Z',
  contacts: [
    {
      id: 'p1',
      name: 'Alex Exemple',
      job_title: 'Responsable achats',
      email: 'alex@banque-ouest.example',
      phone: '+33 1 23 45 67 89',
    },
    { id: 'p2', name: 'Sam Fictif', job_title: null, email: null, phone: null },
  ],
  ...values,
})

/** Row of the list, as the API sends it. */
const row = (values: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Banque Ouest',
  sector_id: 's1',
  sector_name: 'Banque et assurance',
  city: 'Nantes',
  owner_id: 'u-commercial',
  owner_name: 'Sophie Exemple',
  contact_count: 2,
  archived_at: null,
  ...values,
})

/** Page of the list as the API sends it; `total` counts the clients of every page. */
const pageOf = (items: unknown[], total = items.length) => ({ items, total })

/** Routes every client page needs: the sectors and the owners to choose from. */
const REFERENCES: MockRoutes = {
  'GET /sectors': { json: SECTORS },
  'GET /clients/owners': { json: OWNERS },
  'GET /projects': { json: { items: [], total: 0 } },
}

test.describe('liste des clients', () => {
  test('liste les clients avec leur secteur, leur ville, leur responsable et leurs contacts', async ({
    page,
  }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...REFERENCES,
        'GET /clients': {
          json: pageOf([
            row(),
            row({
              id: 'c2',
              name: 'Transports Fictifs',
              sector_id: null,
              sector_name: null,
              city: null,
              owner_name: 'Alex Fictif',
              contact_count: 0,
              archived_at: '2026-06-01T00:00:00Z',
            }),
          ]),
        },
      },
      '/clients',
    )

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clients')
    await expect(page.getByText('2 clients')).toBeVisible()
    const rows = page.getByRole('row')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText('Banque Ouest')
    await expect(rows.nth(1)).toContainText('Banque et assurance · Nantes')
    await expect(rows.nth(1)).toContainText('Sophie Exemple')
    await expect(rows.nth(2)).toContainText('Archivé')
    await expect(page.getByRole('link', { name: 'Banque Ouest' })).toHaveAttribute(
      'href',
      '/clients/c1',
    )
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toContainText(
      'Clients',
    )
  })

  test('annonce une liste vide', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { ...REFERENCES, 'GET /clients': { json: pageOf([]) } },
      '/clients',
    )
    await expect(page.getByText('Aucun client trouvé.')).toBeVisible()
    await expect(page.getByText('0 client')).toBeVisible()
  })

  test('envoie les filtres posés au serveur', async ({ page }) => {
    const queries: string[] = []
    await openAs(
      page,
      user('commercial'),
      {
        ...REFERENCES,
        'GET /clients': ({ query }: MockContext) => {
          queries.push(query.toString())
          return { json: pageOf([row()]) }
        },
      },
      '/clients',
    )

    await page.getByLabel('Rechercher').fill('banque')
    await page.getByLabel('Secteur').selectOption('s1')
    await page.getByLabel('Mes clients uniquement').check()
    await page.getByLabel('Afficher les clients archivés').check()
    await page.getByRole('button', { name: 'Rechercher' }).click()

    await expect
      .poll(() => queries.at(-1))
      .toBe('q=banque&sector_id=s1&mine=true&include_archived=true')
    expect(queries[0]).toBe('')
  })

  test('charge les clients par pages et met le focus sur le premier client ajouté', async ({
    page,
  }) => {
    const queries: string[] = []
    await openAs(
      page,
      user('commercial'),
      {
        ...REFERENCES,
        'GET /clients': ({ query }: MockContext) => {
          queries.push(query.toString())
          return query.get('offset') === '1'
            ? { json: pageOf([row({ id: 'c2', name: 'Transports Fictifs' })], 2) }
            : { json: pageOf([row()], 2) }
        },
      },
      '/clients',
    )

    await expect(page.getByText('2 clients')).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(2)
    await page.getByRole('button', { name: 'Afficher plus de clients' }).click()

    await expect(page.getByRole('row')).toHaveCount(3)
    await expect(page.getByRole('link', { name: 'Transports Fictifs' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Afficher plus de clients' })).toHaveCount(0)
    expect(queries).toEqual(['', 'offset=1'])
  })

  test('crée un client puis ouvre sa fiche', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...REFERENCES,
        'GET /clients': { json: pageOf([row()]) },
        'POST /clients': ({ body }) => ({
          status: 201,
          json: sheet({ id: 'c9', ...(body as object), contacts: [] }),
        }),
        'GET /clients/:id': { json: sheet({ id: 'c9', name: 'Nouveau Client', contacts: [] }) },
      },
      '/clients',
    )

    await page.getByRole('button', { name: 'Nouveau client' }).click()
    await expect(page.getByRole('heading', { name: 'Nouveau client', level: 2 })).toBeFocused()
    await expect(page.getByLabel('Responsable d’affaires')).toHaveValue('u-commercial')
    await page.getByLabel('Raison sociale').fill('Nouveau Client')
    await page.getByLabel('SIRET (facultatif)').fill('123 456 789 00012')
    await page.getByLabel('Secteur (facultatif)').selectOption('s2')
    await page.getByLabel('Ville (facultatif)').fill('Lille')
    await page.getByLabel('Présentation sur les CV').selectOption('Anonymisé')
    await page.getByLabel('Libellé anonymisé').fill('Banque régionale')
    await page.getByRole('button', { name: 'Créer le client' }).click()

    await expect(page).toHaveURL('/clients/c9')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nouveau Client')
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      name: 'Nouveau Client',
      siret: '123 456 789 00012',
      sector_id: 's2',
      address: null,
      postal_code: null,
      city: 'Lille',
      country: null,
      email_domain: null,
      citation_rule: 'anonymized',
      anonymized_label: 'Banque régionale',
      owner_id: 'u-commercial',
    })
  })

  test('affiche la raison du refus d’un nom déjà pris et garde le formulaire', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...REFERENCES,
        'GET /clients': { json: pageOf([row()]) },
        'POST /clients': {
          status: 409,
          json: {
            code: 'CLIENT_DUPLICATE',
            message: 'Un client porte déjà ce nom (il est peut-être archivé).',
          },
        },
      },
      '/clients',
    )

    await page.getByRole('button', { name: 'Nouveau client' }).click()
    await page.getByLabel('Raison sociale').fill('Banque Ouest')
    await page.getByRole('button', { name: 'Créer le client' }).click()

    await expect(page.getByRole('status')).toContainText('porte déjà ce nom')
    await expect(page.getByLabel('Raison sociale')).toHaveValue('Banque Ouest')
    await expectNoA11yViolations(page)
  })

  test('tient dans un écran de 320 px de large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(
      page,
      user('commercial'),
      { ...REFERENCES, 'GET /clients': { json: pageOf([row()]) } },
      '/clients',
    )

    await page.getByRole('button', { name: 'Nouveau client' }).click()
    await expect(page.getByRole('region', { name: 'Clients' })).toHaveAttribute('tabindex', '0')
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })

  test('renvoie à l’accueil un rôle qui ne gère pas les clients', async ({ page }) => {
    await openAs(page, user('hr'), { 'GET /consultants': { json: [] } }, '/clients')
    await expect(page).toHaveURL('/consultants')
    await expect(
      page.getByRole('navigation', { name: 'Navigation principale' }).getByText('Clients'),
    ).toHaveCount(0)
  })
})

test.describe('fiche client', () => {
  /** Opens the sheet of the client `c1` with the routes of the writes given. */
  const openSheet = (
    page: Parameters<typeof openAs>[0],
    routes: MockRoutes = {},
    values: Record<string, unknown> = {},
  ) =>
    openAs(
      page,
      user('commercial'),
      { ...REFERENCES, 'GET /clients/:id': { json: sheet(values) }, ...routes },
      '/clients/c1',
    )

  test('affiche le compte et les contacts du client', async ({ page }) => {
    await openSheet(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Banque Ouest')
    await expect(page.getByText('Client depuis 2024')).toBeVisible()
    const account = page.getByRole('region', { name: 'Compte' })
    await expect(account).toContainText('Sophie Exemple')
    await expect(account).toContainText('123 456 789 00012')
    await expect(account).toContainText('44000 Nantes')
    await expect(account).toContainText('banque-ouest.example')
    const contacts = page.getByRole('region', { name: 'Contacts' })
    await expect(contacts).toContainText('Responsable achats')
    await expect(contacts.getByRole('link', { name: 'alex@banque-ouest.example' })).toHaveAttribute(
      'href',
      'mailto:alex@banque-ouest.example',
    )
    await expect(contacts.getByRole('link', { name: '+33 1 23 45 67 89' })).toHaveAttribute(
      'href',
      'tel:+33123456789',
    )
    await expect(page.getByRole('navigation', { name: 'Fil d’Ariane' })).toContainText('Clients')
  })

  test('liste les projets du client et ouvre le formulaire d’un nouveau', async ({ page }) => {
    await openSheet(page, {
      'GET /projects': {
        json: {
          items: [
            {
              id: 'j1',
              name: 'Refonte du portail',
              client_id: 'c1',
              client_name: 'Banque Ouest',
              start_on: '2026-02-01',
              end_on: null,
              status: 'ongoing',
              consultant_count: 2,
              skills: [],
            },
          ],
          total: 1,
        },
      },
      'GET /projects/skills': { json: [] },
      'GET /clients': { json: pageOf([row()]) },
    })
    const projects = page.getByRole('region', { name: 'Projets chez ce client' })
    await expect(projects).toContainText('2 consultants')
    await expect(projects.getByRole('link', { name: 'Refonte du portail' })).toHaveAttribute(
      'href',
      '/projets/j1',
    )
    await expectNoA11yViolations(page)
    await projects.getByRole('link', { name: 'Créer un projet' }).click()
    await expect(page.getByRole('heading', { name: 'Nouveau projet' })).toBeFocused()
    await expect(page.getByLabel('Client', { exact: true }).first()).toHaveValue('c1')
  })

  test('modifie la fiche', async ({ page }) => {
    const calls = await openSheet(page, {
      'PATCH /clients/:id': ({ body }) => ({ json: sheet(body as Record<string, unknown>) }),
    })

    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Modifier le client' })).toBeFocused()
    await page.getByLabel('Ville (facultatif)').fill('Lille')
    await page.getByLabel('Responsable d’affaires').selectOption('u2')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('region', { name: 'Compte' })).toContainText('Lille')
    await expect(page.getByRole('heading', { name: 'Compte' })).toBeFocused()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
      name: 'Banque Ouest',
      city: 'Lille',
      owner_id: 'u2',
    })
  })

  test('ajoute, modifie puis supprime un contact', async ({ page }) => {
    const calls = await openSheet(page, {
      'POST /clients/:id/contacts': ({ body }) => ({
        status: 201,
        json: { id: 'p3', ...(body as object) },
      }),
      'PATCH /clients/:id/contacts/:contactId': ({ body }) => ({
        json: {
          id: 'p1',
          name: 'Alex Exemple',
          email: null,
          phone: null,
          job_title: null,
          ...(body as object),
        },
      }),
      'DELETE /clients/:id/contacts/:contactId': { status: 204 },
    })
    const contacts = page.getByRole('region', { name: 'Contacts' })

    await contacts.getByRole('button', { name: 'Ajouter un contact' }).click()
    await expect(page.getByRole('heading', { name: 'Nouveau contact' })).toBeFocused()
    await page.getByLabel('Nom', { exact: true }).fill('Robin Exemple')
    await page.getByLabel('E-mail (facultatif)').fill('robin@banque-ouest.example')
    await page.getByRole('button', { name: 'Ajouter le contact' }).click()
    await expect(contacts).toContainText('Robin Exemple')
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      name: 'Robin Exemple',
      job_title: null,
      email: 'robin@banque-ouest.example',
      phone: null,
    })

    await contacts.getByRole('button', { name: 'Modifier Alex Exemple' }).click()
    await page.getByLabel('Fonction (facultatif)').fill('DSI')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(contacts).toContainText('DSI')

    await contacts.getByRole('button', { name: 'Supprimer Sam Fictif' }).click()
    const dialog = page.getByRole('dialog', { name: 'Supprimer ce contact ?' })
    await expect(dialog).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(contacts).not.toContainText('Sam Fictif')
    expect(
      calls.some((call) => call.method === 'DELETE' && call.path === '/clients/c1/contacts/p2'),
    ).toBe(true)
  })

  test('annonce l’absence de contact', async ({ page }) => {
    await openSheet(page, {}, { contacts: [] })
    await expect(page.getByText('Aucun contact.')).toBeVisible()
  })

  test('archive le client puis le restaure', async ({ page }) => {
    await openSheet(page, {
      'POST /clients/:id/archive': { json: sheet({ archived_at: '2026-06-01T00:00:00Z' }) },
      'POST /clients/:id/restore': { json: sheet() },
    })

    await page.getByRole('button', { name: 'Archiver' }).click()
    await expect(page.getByText('Ce client est archivé')).toBeVisible()
    await expect(page.getByRole('status')).toHaveText('Client archivé.')
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ajouter un contact' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Supprimer Sam Fictif' })).toHaveCount(0)
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Restaurer' }).click()
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toBeVisible()
    await expect(page.getByRole('status')).toHaveText('Client restauré.')
  })

  test('relit la fiche quand le client a été archivé par un autre pendant la modification', async ({
    page,
  }) => {
    let archived = false
    await openAs(
      page,
      user('commercial'),
      {
        ...REFERENCES,
        'GET /clients/:id': () => ({
          json: sheet(archived ? { archived_at: '2026-06-01T00:00:00Z' } : {}),
        }),
        'PATCH /clients/:id': () => {
          archived = true
          return {
            status: 409,
            json: {
              code: 'CLIENT_ARCHIVED',
              message:
                'Ce client est archivé : restaurez-le pour modifier sa fiche ou ses contacts.',
            },
          }
        },
      },
      '/clients/c1',
    )

    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await page.getByLabel('Ville (facultatif)').fill('Lille')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toContainText('est archivé')
    await expect(page.getByText('Ce client est archivé : il n’apparaît plus')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Restaurer' })).toBeVisible()
    await expect(page.getByLabel('Ville (facultatif)')).toHaveCount(0)
  })

  test('affiche l’erreur d’un client introuvable', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        ...REFERENCES,
        'GET /clients/:id': {
          status: 404,
          json: { code: 'CLIENT_NOT_FOUND', message: 'Client introuvable.' },
        },
      },
      '/clients/inconnu',
    )
    await expect(page.getByRole('status')).toHaveText('Client introuvable.')
  })

  test('tient dans un écran de 320 px de large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openSheet(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Banque Ouest')
    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })
})
