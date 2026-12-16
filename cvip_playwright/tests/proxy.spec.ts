import { expect, test } from './support/fixtures'

// The frontend is served by nginx (or Vite in dev), which strips the /api prefix before the backend.
test.describe('proxy /api', () => {
  test('GET /api/health atteint le backend', async ({ request }) => {
    const response = await request.get('/api/health')

    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', db: 'connected' })
  })

  test('une route d’API inconnue exige d’abord une session, avec l’erreur structurée du backend', async ({
    request,
  }) => {
    const response = await request.get('/api/inconnue')

    expect(response.status()).toBe(401)
    expect(await response.json()).toMatchObject({ code: 'AUTH_REQUIRED' })
  })

  test('une route du frontend retombe sur l’application (secours SPA)', async ({ page }) => {
    const response = await page.goto('/une/route/inconnue')

    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable')
    // Without a session the home page leads to the login page.
    await page.getByRole('link', { name: "Retour à l'accueil" }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Connexion')
  })
})

test.describe('cache du frontend', () => {
  for (const path of ['/', '/index.html', '/mon-cv', '/une/route/profonde']) {
    test(`la page d’entrée est revalidée sur ${path}`, async ({ request }) => {
      const response = await request.get(path)

      expect(response.status()).toBe(200)
      expect(response.headers()['content-type']).toContain('text/html')
      expect(response.headers()['cache-control']).toBe('no-cache')

      const revalidation = await request.get(path, {
        headers: { 'If-None-Match': response.headers().etag ?? '' },
      })
      expect(revalidation.status()).toBe(304)
      expect(revalidation.headers()['cache-control']).toBe('no-cache')
    })
  }

  test('les fichiers hachés par Vite sont en cache long et immuable', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const paths = [...html.matchAll(/"(\/assets\/[^"]+)"/g)].map((match) => match[1] ?? '')
    expect(paths.length).toBeGreaterThan(0)

    for (const path of paths) {
      const response = await request.get(path)

      expect(response.status()).toBe(200)
      expect(response.headers()['cache-control']).toBe('public, max-age=31536000, immutable')
    }
  })

  test('le repli servi à la place d’un fichier disparu n’est pas immuable', async ({ request }) => {
    const response = await request.get('/assets/disparu-00000000.js')

    expect(response.headers()['cache-control']).toBe('no-cache')
  })

  test('les réponses de l’API gardent leurs en-têtes de sécurité, sans règle de cache ajoutée', async ({
    request,
  }) => {
    const headers = (await request.get('/api/health')).headers()

    expect(headers['content-security-policy']).toContain("default-src 'self'")
    expect(headers['strict-transport-security']).toContain('max-age=')
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['x-frame-options']).toBe('SAMEORIGIN')
    expect(headers['referrer-policy']).toBe('no-referrer')
    expect(headers['cache-control']).toBeUndefined()
  })
})
