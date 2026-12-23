import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import { accessRequest, inDays, share, user } from './support/data'

const ROUTES = { 'GET /shares': { json: { items: [share()], total: 1 } } }
/** Links of a new recipient, as the API answers them. */
const ISSUED = {
  expires_at: inDays(20),
  recipients: [
    {
      id: 'r2',
      name: 'Dana Demande',
      email: 'dana@client.example',
      path: '/p/abc',
      password: 'Mot-de-passe-fictif-1',
    },
  ],
}

test.describe('partages', () => {
  test('liste les partages, cherche et montre les terminés à la demande', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      {
        'GET /shares': ({ query }) => ({
          json: {
            items: [
              ...(query.get('q') === 'rien' ? [] : [share()]),
              ...(query.get('include_ended') === 'true'
                ? [share({ id: 's2', revoked_at: inDays(-2) })]
                : []),
            ],
            total: 1,
          },
        }),
      },
      '/partages',
    )

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Partages')
    const cards = page.getByRole('heading', { level: 2, name: /Camille Exemple/ })
    await expect(cards).toHaveCount(1)
    await expect(page.getByText(/Enseigne Alpha/)).toBeVisible()
    await expect(page.getByText(/3\sconsultations/)).toBeVisible()

    await page.getByRole('checkbox', { name: 'Afficher aussi les partages terminés' }).check()
    await expect(cards).toHaveCount(2)
    await expect(page.getByText(/Terminé le/)).toBeVisible()
    await page.getByRole('checkbox', { name: 'Afficher aussi les partages terminés' }).uncheck()

    await page.getByRole('searchbox', { name: 'Consultant, client ou destinataire' }).fill('rien')
    await expect(page.getByText('Aucun partage.')).toBeVisible()
  })

  test('tient dans un écran de 320 px de large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'GET /access-requests': { json: [accessRequest()] } },
      '/partages',
    )
    await expect(page.getByRole('heading', { name: 'À traiter' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Camille Exemple/ })).toBeVisible()

    const [viewport, content] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(content).toBeLessThanOrEqual(viewport!)
  })

  test('prolonge un accès d’une durée au choix, puis l’annule', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'PATCH /shares/s1': { json: share() } },
      '/partages',
    )
    await page.getByRole('button', { name: 'Prolonger' }).click()
    const dialog = page.getByRole('dialog', { name: 'Prolonger l’accès' })
    await expect(dialog.getByRole('radio', { name: '30 jours' })).toBeChecked()
    await expect(dialog.getByRole('radio', { name: '30 jours' })).toBeFocused()
    await expect(dialog.getByText(/Nouvel accès ouvert jusqu’au/)).toBeVisible()
    await expectNoA11yViolations(page)

    await dialog.getByRole('radio', { name: 'Autre durée' }).check()
    await dialog.getByLabel(/^Nombre de jours/).fill('12')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Prolonger' }).click()

    await expect(page.locator('.toast')).toContainText('Accès ouvert jusqu’au')
    await page.getByRole('button', { name: 'Annuler', exact: true }).click()
    await expect.poll(() => calls.filter(({ method }) => method === 'PATCH').length).toBe(2)
    const ends = calls
      .filter(({ method }) => method === 'PATCH')
      .map(({ body }) => Date.parse((body as { expires_at: string }).expires_at))
    expect(Math.round((ends[0]! - ends[1]!) / (24 * 60 * 60 * 1000))).toBe(12)
  })

  test('ajoute un destinataire et donne son lien', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      { ...ROUTES, 'POST /shares/s1/recipients': { status: 201, json: ISSUED } },
      '/partages',
    )
    await page.getByRole('button', { name: 'Ajouter un destinataire' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un destinataire' })
    await dialog.getByLabel('Nom').fill('Dana Demande')
    await dialog.getByLabel('E-mail').fill('dana@client.example')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Créer le lien' }).click()

    const issued = page.getByRole('dialog', { name: 'Liens à transmettre' })
    await issued.getByRole('button', { name: 'Afficher le mot de passe de Dana Demande' }).click()
    await expect(issued).toContainText('Mot-de-passe-fictif-1')
    await expectNoA11yViolations(page)

    // Sans presse-papiers réel : son autorisation dépend du navigateur.
    await page.evaluate('navigator.clipboard.writeText = () => Promise.resolve()')
    await issued.getByRole('button', { name: 'Copier le lien de Dana Demande' }).click()
    const copied = issued.getByRole('button', { name: 'Copié : Copier le lien de Dana Demande' })
    await expect(copied).toBeVisible()
    await expectNoA11yViolations(page)
    await expect(copied).toHaveCount(0)
    expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({
      recipients: [{ name: 'Dana Demande', email: 'dana@client.example' }],
    })
  })
})

test.describe('demandes d’accès', () => {
  test('le menu les compte et « Donner l’accès » crée le lien', async ({ page }) => {
    let waiting = [accessRequest()]
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...ROUTES,
        'GET /access-requests': () => ({ json: waiting }),
        'POST /access-requests/q1/accept': () => {
          waiting = []
          return { status: 201, json: ISSUED }
        },
      },
      '/partages',
    )
    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await expect(nav.getByRole('link', { name: /Partages.*1 demande d’accès/ })).toBeVisible()
    const requests = page.getByRole('region', { name: 'À traiter' })
    await expect(requests).toContainText('Dana Demande demande un accès')
    await expect(requests).toContainText('partagé par Dominique Fictif')

    await requests.getByRole('button', { name: 'Donner l’accès à Dana Demande' }).click()
    const dialog = page.getByRole('dialog', { name: 'Donner l’accès' })
    await expect(dialog.getByLabel('Accès ouvert')).toContainText(', comme les autres')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Donner l’accès' }).click()

    const issued = page.getByRole('dialog', { name: 'Liens à transmettre' })
    await issued.getByRole('button', { name: 'Afficher le mot de passe de Dana Demande' }).click()
    await expect(issued).toContainText('Mot-de-passe-fictif-1')
    await expect(requests).toHaveCount(0)
    expect(calls.some(({ path }) => path === '/access-requests/q1/accept')).toBe(true)
  })

  test('se refusent après confirmation', async ({ page }) => {
    let waiting = [accessRequest()]
    await openAs(
      page,
      user('admin'),
      {
        ...ROUTES,
        'GET /access-requests': () => ({ json: waiting }),
        'POST /access-requests/q1/refuse': () => {
          waiting = []
          return { json: {} }
        },
      },
      '/partages',
    )

    await page.getByRole('button', { name: 'Refuser la demande de Dana Demande' }).click()
    const dialog = page.getByRole('dialog', { name: 'Refuser cette demande ?' })
    await expect(dialog).toContainText('CViP n’envoie pas d’e-mail')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Refuser' }).click()

    await expect(page.getByText('Demande refusée')).toBeVisible()
    await expect(page.getByRole('region', { name: 'À traiter' })).toHaveCount(0)
  })
})

test.describe('« Tout » sur téléphone', () => {
  test('compte les demandes de l’entrée qu’il cache', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'La barre du bas n’existe que sur téléphone.')
    await openAs(
      page,
      user('commercial', { roles: ['commercial', 'consultant'] }),
      { ...ROUTES, 'GET /access-requests': { json: [accessRequest()] } },
      '/partages',
    )

    await page.getByRole('button', { name: 'Tout le menu, 1 demande d’accès' }).click()

    await expect(page.getByRole('menuitem', { name: 'Partages, 1 demande d’accès' })).toBeVisible()
  })
})

test.describe('« Qui a reçu mon CV »', () => {
  test('le consultant voit qui a reçu son CV, sans rien pouvoir changer', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv/partages')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Qui a reçu mon CV')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('AO fictif — Client exemple')
    await expect(page.getByText('alex@client.example')).toBeVisible()
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
  })

  test('dit quand le CV n’a été partagé avec personne', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      { 'GET /shares': { json: { items: [], total: 0 } } },
      '/mon-cv/partages',
    )

    await expect(page.getByText('Votre CV n’a encore été partagé avec personne.')).toBeVisible()
  })
})
