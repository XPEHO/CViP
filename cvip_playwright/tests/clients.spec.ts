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
  project_count: 1,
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
  'GET /shares': { json: { items: [], total: 0 } },
  'GET /clients': { json: { items: [row()], total: 1 } },
}

/** Project of the client, as the list of projects sends it. */
const project = {
  id: 'j1',
  name: 'Refonte du portail',
  client_id: 'c1',
  client_name: 'Banque Ouest',
  start_on: '2026-02-01',
  end_on: null,
  status: 'ongoing',
  consultant_count: 1,
  consultants: [{ id: 'k1', name: 'Camille Exemple' }],
  skills: [],
}

/** Opens « Clients et projets » as a commercial. */
const open = (
  page: Parameters<typeof openAs>[0],
  routes: MockRoutes = {},
  path = '/clients',
  values: Record<string, unknown> = {},
) =>
  openAs(
    page,
    user('commercial'),
    { ...REFERENCES, 'GET /clients/:id': { json: sheet(values) }, ...routes },
    path,
  )

/** Fails when the page is wider than the screen. */
async function expectNoOverflow(page: Parameters<typeof openAs>[0]): Promise<void> {
  const [viewport, content] = await page.evaluate<number[]>(
    '[innerWidth, document.documentElement.scrollWidth]',
  )
  expect(content).toBeLessThanOrEqual(viewport!)
}

/** A screen wide enough for the sheet beside the list, and one where it unfolds in it. */
const WIDE = { width: 1280, height: 720 }
const NARROW = { width: 390, height: 664 }

/** Row of a client in the list, which its sheet unfolds under. */
const clientRow = (page: Parameters<typeof openAs>[0], id: string) =>
  page.locator(`.clients li > a:has(b:text-is("Client ${id}"))`)

/** Forty clients, each with a sheet taller than a small screen. */
const MANY: MockRoutes = {
  'GET /clients': {
    json: pageOf(
      Array.from({ length: 40 }, (_, i) => row({ id: `c${i + 1}`, name: `Client ${i + 1}` })),
    ),
  },
  'GET /clients/:id': ({ params }: MockContext) => ({
    json: sheet({ id: params.id, name: `Client ${params.id!.slice(1)}` }),
  }),
  'GET /projects': {
    json: pageOf(Array.from({ length: 12 }, (_, i) => ({ ...project, id: `j${i}` }))),
  },
}

/** Shows a part of the sheet of the client. */
const show = (page: Parameters<typeof openAs>[0], name: string) =>
  page.getByRole('group', { name: 'Rubrique du client' }).getByText(name).click()

test.describe('liste des clients', () => {
  test('montre les clients et la fiche du premier sur un grand écran', async ({ page }) => {
    await page.setViewportSize(WIDE)
    await open(page, {
      'GET /clients': {
        json: pageOf([
          row(),
          row({
            id: 'c2',
            name: 'Transports Fictifs',
            sector_name: null,
            project_count: 0,
            archived_at: '2026-06-01T00:00:00Z',
          }),
        ]),
      },
    })

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clients et projets')
    const list = page.getByRole('list', { name: 'Clients' })
    await expect(list.getByRole('link').first()).toContainText('Banque et assurance, 1 projet')
    await expect(list.getByRole('link').nth(1)).toContainText('archivé')
    await expect(list.getByRole('link').first()).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('heading', { level: 2, name: 'Banque Ouest' })).toBeVisible()
  })

  test('cherche pendant la saisie et garde la liste d’un client à l’autre', async ({ page }) => {
    const queries: string[] = []
    await open(page, {
      'GET /clients': ({ query }: MockContext) => {
        queries.push(query.toString())
        return {
          json: pageOf([row(), row({ id: 'c2', name: 'Transports Fictifs' })]),
        }
      },
    })

    await page.getByLabel('Client, secteur ou SIRET').fill('a')
    await page.getByLabel('Mes clients uniquement').check()
    await expect.poll(() => queries.at(-1)).toBe('q=a&mine=true')
    await page.getByRole('link', { name: 'Transports Fictifs' }).click()
    await expect(page).toHaveURL('/clients/c2')
    await expect(page.getByLabel('Client, secteur ou SIRET')).toHaveValue('a')
  })

  test('annonce une liste vide', async ({ page }) => {
    await open(page, { 'GET /clients': { json: pageOf([]) } })
    await expect(page.getByText('Aucun client.')).toBeVisible()
  })

  test('charge les clients par pages et met le focus sur le premier ajouté', async ({ page }) => {
    await open(page, {
      'GET /clients': ({ query }: MockContext) =>
        query.get('offset') === '1'
          ? { json: pageOf([row({ id: 'c2', name: 'Transports Fictifs' })], 2) }
          : { json: pageOf([row()], 2) },
    })
    await page.getByRole('button', { name: 'Afficher plus de clients' }).click()
    await expect(page.getByRole('link', { name: 'Transports Fictifs' })).toBeFocused()
  })

  test('crée un client dans une fenêtre puis ouvre sa fiche', async ({ page }) => {
    const calls = await open(page, {
      'POST /clients': ({ body }) => ({
        status: 201,
        json: sheet({ id: 'c9', ...(body as object), contacts: [] }),
      }),
      'GET /clients/:id': { json: sheet({ id: 'c9', name: 'Nouveau Client', contacts: [] }) },
    })

    await page.getByRole('button', { name: 'Nouveau client' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau client' })
    await expect(dialog.getByLabel('Raison sociale')).toBeFocused()
    await expect(dialog.getByLabel('Responsable d’affaires')).toHaveValue('u-commercial')
    await dialog.getByLabel('Raison sociale').fill('Nouveau Client')
    await dialog.getByLabel('SIRET (facultatif)').fill('123 456 789 00012')
    await dialog.getByLabel('Secteur (facultatif)').selectOption('s2')
    await dialog.getByLabel('Ville (facultatif)').fill('Lille')
    await dialog.getByText('Anonymisé').click()
    await dialog.getByLabel('Libellé affiché à la place').fill('Banque régionale')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Créer le client' }).click()

    await expect(page).toHaveURL('/clients/c9')
    await expect(page.getByRole('heading', { level: 2, name: 'Nouveau Client' })).toBeVisible()
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      name: 'Nouveau Client',
      siret: '123 456 789 00012',
      sector_id: 's2',
      address: null,
      postal_code: null,
      city: 'Lille',
      country: 'France',
      email_domain: null,
      citation_rule: 'anonymized',
      anonymized_label: 'Banque régionale',
      owner_id: 'u-commercial',
    })
  })

  test('se quitte par un clic à côté, sans perdre la saisie en silence', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'Nouveau client' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau client' })
    await expect(dialog).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: 'Nouveau client' }).click()
    await dialog.getByLabel('Raison sociale').fill('Nouveau Client')
    await page.mouse.click(5, 5)
    const question = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    await expect(question).toContainText('ne sont pas enregistrées')
    await expectNoA11yViolations(page)
    await question.getByRole('button', { name: 'Continuer la saisie' }).click()
    await expect(dialog.getByLabel('Raison sociale')).toHaveValue('Nouveau Client')

    await page.keyboard.press('Escape')
    await question.getByRole('button', { name: 'Ne pas enregistrer' }).click()
    await expect(dialog).toBeHidden()
  })

  test('se rouvre sur son premier champ après avoir demandé que faire de la saisie', async ({
    page,
  }) => {
    await open(page)
    const dialog = page.getByRole('dialog', { name: 'Nouveau client' })
    await page.getByRole('button', { name: 'Nouveau client' }).click()
    await dialog.getByLabel('Raison sociale').fill('Nouveau Client')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Ne pas enregistrer' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: 'Nouveau client' }).click()
    await expect(dialog.getByLabel('Raison sociale')).toBeFocused()
  })

  test('rend la page quand l’enregistrement finit pendant la question', async ({ page }) => {
    await open(
      page,
      { 'PATCH /clients/:id': ({ body }) => ({ json: sheet(body as Record<string, unknown>) }) },
      '/clients/c1',
    )
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/clients/c1', async (route) => {
      if (route.request().method() === 'PATCH') await held
      await route.fallback()
    })
    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await page.getByLabel('Ville (facultatif)').fill('Lille')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })).toBeVisible()
    release()

    await expect(page.getByText('Client enregistré')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await show(page, 'Fiche')
    await expect(page.getByText('123 456 789 00012')).toBeVisible()
  })

  test('garde la fiche à l’écran quand on choisit un client loin dans la liste', async ({
    page,
  }) => {
    await page.setViewportSize(WIDE)
    await open(page, MANY)
    const title = (name: string) => page.getByRole('heading', { level: 2, name, exact: true })
    await expect(title('Client 1')).toBeInViewport()
    await clientRow(page, '40').click()
    await expect(title('Client 40')).toBeInViewport({ ratio: 1 })
  })

  test('garde la fenêtre sur un nom déjà pris', async ({ page }) => {
    await open(page, {
      'POST /clients': {
        status: 409,
        json: {
          code: 'CLIENT_DUPLICATE',
          message: 'Un client porte déjà ce nom (il est peut-être archivé).',
        },
      },
    })

    await page.getByRole('button', { name: 'Nouveau client' }).click()
    await page.getByLabel('Raison sociale').fill('Banque Ouest')
    await page.getByRole('button', { name: 'Créer le client' }).click()

    await expect(page.getByRole('alert')).toContainText('porte déjà ce nom')
    await expect(page.getByLabel('Raison sociale')).toHaveValue('Banque Ouest')
    await expectNoA11yViolations(page)
  })

  test('renvoie à l’accueil un rôle qui ne gère pas les clients', async ({ page }) => {
    await openAs(page, user('hr'), { 'GET /consultants': { json: [] } }, '/clients')
    await expect(page).toHaveURL('/consultants')
  })
})

test.describe('fiche dépliée sous la ligne, sur un écran étroit', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(NARROW)
  })

  test('se déplie sous la ligne touchée puis se replie', async ({ page }) => {
    await open(page, MANY)
    const first = clientRow(page, '1')
    await expect(first).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toHaveCount(0)

    await clientRow(page, '2').click()
    await expect(page).toHaveURL('/clients/c2')
    await expect(clientRow(page, '2')).toHaveAttribute('aria-expanded', 'true')
    const unfolded = page.locator('.clients li:nth-child(2)')
    await expect(unfolded.getByRole('button', { name: 'Modifier', exact: true })).toBeVisible()
    await expect(unfolded.getByRole('link', { name: 'Refonte du portail' }).first()).toBeVisible()
    await expectNoOverflow(page)
    await expectNoA11yViolations(page)

    await clientRow(page, '2').click()
    await expect(page).toHaveURL('/clients')
    await expect(clientRow(page, '2')).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toHaveCount(0)
  })

  test('ramène en vue la ligne choisie quand une fiche se replie au-dessus', async ({ page }) => {
    await open(page, MANY)
    await clientRow(page, '1').click()
    await expect(page.getByRole('link', { name: 'Refonte du portail' })).toHaveCount(12)
    // Far below the row of the first client: folding its sheet moves this row out of the screen.
    await clientRow(page, '2').click()
    await expect(page).toHaveURL('/clients/c2')
    await expect(clientRow(page, '2')).toBeInViewport({ ratio: 1 })
    await expect(
      page.locator('.clients li:nth-child(2)').getByRole('button', { name: 'Modifier' }),
    ).toBeInViewport()
  })

  test('se déplie et se replie au clavier, le focus restant sur la ligne', async ({ page }) => {
    await open(page, MANY)
    const second = clientRow(page, '2')
    await second.focus()
    await page.keyboard.press('Enter')
    await expect(second).toHaveAttribute('aria-expanded', 'true')
    await expect(
      page.locator('.clients li:nth-child(2)').getByRole('button', { name: 'Modifier' }),
    ).toBeVisible()
    await expect(second).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(second).toHaveAttribute('aria-expanded', 'false')
    await expect(second).toBeFocused()
  })

  test('ne montre pas la fiche quittée sous la ligne suivante', async ({ page }) => {
    await open(page, MANY, '/clients/c1')
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/clients/c2', async (route) => {
      await held
      await route.fallback()
    })
    await clientRow(page, '2').click()
    const unfolded = page.locator('.clients li:nth-child(2)')
    await expect(unfolded.getByText('Chargement…')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toBeHidden()
    release()
    await expect(unfolded.getByRole('button', { name: 'Modifier', exact: true })).toBeVisible()
  })

  test('change de largeur sans perdre la saisie d’une fenêtre ouverte', async ({ page }) => {
    await open(page, {}, '/clients/c1')
    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Modifier le client' })
    await dialog.getByLabel('Ville (facultatif)').fill('Lille')

    for (const size of [WIDE, NARROW]) {
      await page.setViewportSize(size)
      await expect(page.locator('.clients li .sheet')).toHaveCount(size === WIDE ? 0 : 1)
      await expect(dialog.getByLabel('Ville (facultatif)')).toHaveValue('Lille')
      // Still a modal window: the page behind it stays out of reach.
      expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true)
    }
  })

  test('garde sous la liste la fiche d’un client qui n’y est pas', async ({ page }) => {
    await open(page, { 'GET /clients': { json: pageOf([]) } }, '/clients/c1')
    await expect(page.getByRole('heading', { level: 2, name: 'Banque Ouest' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toBeVisible()
  })
})

test.describe('fiche client', () => {
  test('montre les projets, les contacts, les partages et le compte', async ({ page }) => {
    await open(
      page,
      {
        'GET /projects': { json: { items: [project], total: 1 } },
        'GET /shares': {
          json: {
            items: [
              {
                id: 's1',
                expires_at: '2099-01-05T12:00:00Z',
                allow_download: false,
                revoked_at: null,
                created_at: '2026-12-01T12:00:00Z',
                recipients: [],
                version: { id: 'v1', name: 'Appel d’offres', status: 'sent' },
                consultant: { id: 'k1', first_name: 'Camille', last_name: 'Exemple' },
                client: { id: 'c1', name: 'Banque Ouest' },
              },
            ],
            total: 1,
          },
        },
      },
      '/clients/c1',
    )
    await expect(page.getByRole('link', { name: 'Refonte du portail' })).toHaveAttribute(
      'href',
      '/projets/j1',
    )
    await expect(page.getByText('01/02/2026 – sans date de fin')).toBeVisible()
    await expect(page.getByText('Sur les CV : le nom du client est affiché.')).toBeVisible()
    await expectNoA11yViolations(page)

    await show(page, 'Contacts')
    await expect(page.getByRole('link', { name: '+33 1 23 45 67 89' })).toHaveAttribute(
      'href',
      'tel:+33123456789',
    )
    await expectNoA11yViolations(page)
    await show(page, 'Partages')
    await expect(page.getByText('Jusqu’au 05/01/2099')).toBeVisible()
    await expectNoA11yViolations(page)
    await show(page, 'Fiche')
    await expect(page.getByText('123 456 789 00012')).toBeVisible()
    await expect(page.getByText('2024')).toBeVisible()
  })

  test('crée un projet pour ce client depuis sa fiche', async ({ page }) => {
    await open(page, {}, '/clients/c1')
    await page.getByRole('button', { name: 'Créer un projet' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau projet' })
    await expect(dialog.getByLabel('Client', { exact: true })).toHaveValue('c1')
  })

  test('modifie la fiche', async ({ page }) => {
    const calls = await open(
      page,
      { 'PATCH /clients/:id': ({ body }) => ({ json: sheet(body as Record<string, unknown>) }) },
      '/clients/c1',
    )

    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await page.getByLabel('Ville (facultatif)').fill('Lille')
    await page.getByLabel('Responsable d’affaires').selectOption('u2')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('dialog')).toHaveCount(0)
    // Unfolded under its row, which gives the sector, the sheet only adds the city.
    await expect(page.getByText(/^(Banque et assurance, )?Lille$/)).toBeVisible()
    await expect(page.getByText('Client enregistré')).toBeVisible()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
      city: 'Lille',
      owner_id: 'u2',
    })
  })

  test('ajoute, modifie puis supprime un contact', async ({ page }) => {
    const calls = await open(
      page,
      {
        'POST /clients/:id/contacts': ({ body }) => ({
          status: 201,
          json: { id: 'p3', ...(body as object) },
        }),
        'PATCH /clients/:id/contacts/:contactId': ({ body }) => ({
          json: { id: 'p1', name: 'Alex Exemple', ...(body as object) },
        }),
        'DELETE /clients/:id/contacts/:contactId': { status: 204 },
      },
      '/clients/c1',
    )
    await show(page, 'Contacts')

    await page.getByRole('button', { name: 'Ajouter un contact' }).click()
    await page.getByLabel('Nom', { exact: true }).fill('Robin Exemple')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Robin Exemple')).toBeVisible()

    await page.getByRole('button', { name: 'Modifier Alex Exemple' }).click()
    await page.getByLabel('Fonction (facultatif)').fill('DSI')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('DSI')).toBeVisible()

    await page.getByRole('button', { name: 'Modifier Sam Fictif' }).click()
    await page.getByRole('button', { name: 'Supprimer ce contact' }).click()
    const dialog = page.getByRole('dialog', { name: 'Supprimer ce contact ?' })
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Supprimer le contact' }).click()
    await expect(page.getByRole('button', { name: 'Modifier Sam Fictif' })).toHaveCount(0)
    expect(
      calls.some((call) => call.method === 'DELETE' && call.path === '/clients/c1/contacts/p2'),
    ).toBe(true)
  })

  test('archive après confirmation, et « Annuler » restaure', async ({ page }) => {
    const calls = await open(
      page,
      {
        'POST /clients/:id/archive': { json: sheet({ archived_at: '2026-06-01T00:00:00Z' }) },
        'POST /clients/:id/restore': { json: sheet() },
      },
      '/clients/c1',
    )

    await page.getByRole('button', { name: 'Autres actions' }).click()
    await page.getByRole('menuitem', { name: 'Archiver ce client' }).click()
    const dialog = page.getByRole('dialog', { name: 'Archiver ce client ?' })
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Ne pas archiver' }).click()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    await page.getByRole('button', { name: 'Autres actions' }).click()
    await page.getByRole('menuitem', { name: 'Archiver ce client' }).click()
    await dialog.getByRole('button', { name: 'Archiver', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Restaurer' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toHaveCount(0)
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toBeVisible()
  })

  test('sur un écran étroit, replie la fiche archivée dont la ligne disparaît', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    let archived = false
    const other = row({ id: 'c2', name: 'Transports Fictifs' })
    await open(
      page,
      {
        'GET /clients': () => ({ json: pageOf(archived ? [other] : [row(), other]) }),
        'POST /clients/:id/archive': () => {
          archived = true
          return { json: sheet({ archived_at: '2026-06-01T00:00:00Z' }) }
        },
        'POST /clients/:id/restore': () => {
          archived = false
          return { json: sheet() }
        },
      },
      '/clients/c1',
    )
    await page.getByRole('button', { name: 'Autres actions' }).click()
    await page.getByRole('menuitem', { name: 'Archiver ce client' }).click()
    await page.getByRole('button', { name: 'Archiver', exact: true }).click()

    await expect(page).toHaveURL(/\/clients$/)
    await expect(page.getByRole('link', { name: 'Banque Ouest' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Restaurer' })).toHaveCount(0)
    // The button that had it is gone: the focus goes to the page, not nowhere.
    await expect(page.getByRole('main')).toBeFocused()
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(page.getByRole('link', { name: 'Banque Ouest' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  test('relit la fiche quand le client a été archivé par un autre', async ({ page }) => {
    let archived = false
    await open(
      page,
      {
        'GET /clients/:id': () => ({
          json: sheet(archived ? { archived_at: '2026-06-01T00:00:00Z' } : {}),
        }),
        'PATCH /clients/:id': () => {
          archived = true
          return {
            status: 409,
            json: { code: 'CLIENT_ARCHIVED', message: 'Ce client est archivé.' },
          }
        },
      },
      '/clients/c1',
    )

    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status').filter({ hasText: 'est archivé' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Restaurer' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('affiche l’erreur d’un client introuvable', async ({ page }) => {
    await open(
      page,
      {
        'GET /clients/:id': {
          status: 404,
          json: { code: 'CLIENT_NOT_FOUND', message: 'Client introuvable.' },
        },
      },
      '/clients/inconnu',
    )
    await expect(page.getByRole('status').filter({ hasText: 'introuvable' })).toBeVisible()
  })

  test('tient dans un écran de 320 px de large, fenêtre ouverte', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await open(page, { 'GET /projects': { json: { items: [project], total: 1 } } }, '/clients/c1')
    await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toBeVisible()
    await expectNoOverflow(page)
    // The card of the list hides what sticks out of it: the page alone would not show it.
    const clipped = await page
      .getByRole('list', { name: 'Clients' })
      .evaluate((list) => list.scrollWidth - list.clientWidth)
    expect(clipped).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await expect(page.getByLabel('Raison sociale')).toBeVisible()
    await expectNoOverflow(page)
  })
})
