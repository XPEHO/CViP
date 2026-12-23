import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { hasAdministrator, issuePersonalLink, type PersonalLink } from './support/share'

// The public pages of the personal links are served by the backend, behind the same proxy as the interface.
test.describe('page publique d’un lien personnel : lien indisponible', () => {
  const UNKNOWN_LINK = `/api/p/${'a'.repeat(43)}`

  test('un lien inconnu affiche la page indisponible, sans l’interface interne', async ({
    page,
  }) => {
    const response = await page.goto(UNKNOWN_LINK)

    expect(response?.status()).toBe(404)
    expect(response?.headers()['x-robots-tag']).toContain('noindex')
    expect(response?.headers()['cache-control']).toBe('no-store')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ce CV n’est plus disponible')
    await expect(page.getByRole('main')).toContainText(
      'demandez un nouvel accès à votre interlocuteur XPEHO',
    )
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await expect(page.getByRole('link')).toHaveCount(0)
  })

  test('un jeton mal formé répond la même page', async ({ page }) => {
    const response = await page.goto('/api/p/court')

    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ce CV n’est plus disponible')
  })

  test('le PDF d’un lien inconnu n’est pas servi', async ({ request }) => {
    const response = await request.get(`${UNKNOWN_LINK}/pdf`)

    expect(response.status()).toBe(404)
    expect(response.headers()['content-type']).toContain('text/html')
  })
})

// The server asks browsers to upgrade requests to HTTPS (CSP `upgrade-insecure-requests`): WebKit then sends the
// password form to https://localhost, which the HTTP-only test stack does not serve. Chromium keeps localhost in HTTP.
const WEBKIT_HTTP_NOTE = 'WebKit envoie le formulaire en HTTPS, que la pile de test ne sert pas.'

// These pages need a real account and share: the stack of the run seeds an administrator (E2E_ADMIN_*).
test.describe('page publique d’un lien personnel : mot de passe et CV', () => {
  test.skip(!hasAdministrator(), 'E2E_ADMIN_EMAIL et E2E_ADMIN_PASSWORD sont requis.')

  let link: PersonalLink
  test.beforeAll(async ({ playwright }) => {
    link = await issuePersonalLink(playwright)
  })

  test('la page du mot de passe ne montre pas le CV', async ({ page }) => {
    const response = await page.goto(`/api${link.path}`)

    expect(response?.status()).toBe(200)
    expect(response?.headers()['x-robots-tag']).toContain('noindex')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'CV protégé par un mot de passe',
    )
    await expect(page.getByLabel('Mot de passe')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Afficher le CV' })).toBeVisible()
    await expect(page.locator('body')).not.toContainText(link.consultant)
  })

  test('un collègue du destinataire peut demander un accès', async ({ page, browserName }) => {
    await page.goto(`/api${link.path}`)
    const ask = page.getByRole('link', { name: /Demandez un accès/ })
    // WebKit would follow the link in HTTPS too.
    if (browserName === 'webkit') await page.goto(`/api${link.path}/access-request`)
    else await ask.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Demander un accès')
    await expectNoA11yViolations(page)
    test.skip(browserName === 'webkit', WEBKIT_HTTP_NOTE)

    await page.getByLabel('Prénom et nom').fill('Dana Demande')
    await page.getByLabel('E-mail professionnel').fill('dana')
    await page.getByRole('button', { name: 'Envoyer la demande' }).click()
    await expect(page.getByLabel('E-mail professionnel')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Prénom et nom')).toHaveValue('Dana Demande')
    await expectNoA11yViolations(page)

    await page.getByLabel('E-mail professionnel').fill(`dana-${Date.now()}@client.example`)
    await page.getByLabel('Société').fill('Enseigne Alpha')
    await page.getByRole('button', { name: 'Envoyer la demande' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Demande envoyée')
    await page.getByRole('link', { name: 'Revenir au CV' }).click()
    await expect(page.getByLabel('Mot de passe')).toBeVisible()
  })

  test('un mot de passe erroné est refusé et annoncé', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', WEBKIT_HTTP_NOTE)
    await page.goto(`/api${link.path}`)

    await page.getByLabel('Mot de passe').fill('Mauvais-mot-de-passe-1')
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Afficher le CV' }).click(),
    ])

    expect(response.status()).toBe(401)
    await expect(page.getByText('Mot de passe incorrect.')).toBeVisible()
    await expect(page.locator('body')).not.toContainText(link.consultant)
    await expectNoA11yViolations(page)
  })

  test('le bon mot de passe ouvre le CV, avec le téléchargement autorisé', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'webkit', WEBKIT_HTTP_NOTE)
    await page.goto(`/api${link.path}`)

    await page.getByLabel('Mot de passe').fill(link.password)
    await page.getByRole('button', { name: 'Afficher le CV' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(link.consultant)
    await expect(page.getByRole('link', { name: /Télécharger le PDF/ })).toBeVisible()
    await expect(page.getByLabel('Mot de passe')).toHaveCount(0)
    // XPEHO template: official logo, business engineer of the share, confidentiality notice outside the CV.
    await expect(page.getByRole('img', { name: 'XPEHO' })).toBeVisible()
    await expect(page.getByRole('main')).toContainText('Ingénieur d’affaires')
    await expect(page.getByRole('complementary', { name: 'Confidentialité' })).toContainText(
      'Destinataire : Alex Client, jusqu’au',
    )
    await expect(page.getByRole('main').getByRole('complementary')).toHaveCount(0)
  })

  test('à l’impression, le CV tient sur une feuille A4 blanche, sans les boutons', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'webkit', WEBKIT_HTTP_NOTE)
    await page.goto(`/api${link.path}`)
    await page.getByLabel('Mot de passe').fill(link.password)
    await page.getByRole('button', { name: 'Afficher le CV' }).click()
    await expect(page.locator('body')).toContainText(link.consultant)

    const sheet = page.locator('.cv-sheet')
    // On screen, an A4 sheet: 210 mm ≈ 793.7 CSS px.
    await expect(sheet).toHaveCSS('max-width', /^793\.\d+px$/)

    await page.emulateMedia({ media: 'print' })
    await expect(page.getByRole('link', { name: /Télécharger le PDF/ })).toBeHidden()
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    // On paper, the sheet is the page itself (A4 margins set by @page): no shadow nor width of its own.
    await expect(sheet).toHaveCSS('box-shadow', 'none')
    await expect(sheet).toHaveCSS('max-width', 'none')

    // The automatic accessibility check reads the screen rendering.
    await page.emulateMedia({ media: 'screen' })
  })
})
