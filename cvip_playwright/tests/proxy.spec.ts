import { readFileSync } from 'node:fs'

import type { APIResponse } from '@playwright/test'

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

  test('les réponses de l’API ne reçoivent pas de règle de cache', async ({ request }) => {
    const headers = (await request.get('/api/health')).headers()

    expect(headers['cache-control']).toBeUndefined()
  })
})

test.describe('en-têtes de sécurité', () => {
  const spaHeaders = {
    'content-security-policy': [
      "default-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
  }

  // All the values of a header: `headers()` would merge a duplicate into one string.
  const valuesOf = (response: APIResponse, name: string): string[] =>
    response
      .headersArray()
      .filter((header) => header.name.toLowerCase() === name)
      .map((header) => header.value)

  const expectSpaHeaders = (response: APIResponse): void => {
    for (const [name, value] of Object.entries(spaHeaders)) {
      expect(valuesOf(response, name), name).toEqual([value])
    }
  }

  for (const path of ['/', '/index.html', '/mon-cv', '/une/route/profonde']) {
    test(`la page d’entrée les porte sur ${path}`, async ({ request }) => {
      const response = await request.get(path)

      expect(response.status()).toBe(200)
      expectSpaHeaders(response)
    })
  }

  test('les fichiers hachés par Vite et les fichiers publics les portent', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const assets = [...html.matchAll(/"(\/assets\/[^"]+)"/g)].map((match) => match[1] ?? '')
    expect(assets.length).toBeGreaterThan(0)

    for (const path of [...assets, '/favicon.ico', '/cvip-icon.svg', '/cvip-logo.svg']) {
      const response = await request.get(path)

      expect(response.status(), path).toBe(200)
      expectSpaHeaders(response)
    }
  })

  test('une réponse d’erreur de nginx les porte', async ({ request }) => {
    // A directory without an index file: nginx answers 403 itself.
    const response = await request.get('/assets/')

    expect(response.status()).toBe(403)
    expectSpaHeaders(response)
  })

  for (const path of ['/api/health', '/api/inconnue']) {
    test(`l’API garde ceux de helmet, sans doublon, sur ${path}`, async ({ request }) => {
      const response = await request.get(path)

      const policies = valuesOf(response, 'content-security-policy')
      expect(policies).toHaveLength(1)
      expect(policies[0]).toContain("default-src 'self'")
      expect(policies[0]).toContain("frame-ancestors 'self'")
      expect(valuesOf(response, 'x-content-type-options')).toEqual(['nosniff'])
      expect(valuesOf(response, 'x-frame-options')).toEqual(['SAMEORIGIN'])
      expect(valuesOf(response, 'referrer-policy')).toEqual(['no-referrer'])
      expect(valuesOf(response, 'strict-transport-security')).toHaveLength(1)
    })
  }

  test('la politique laisse à un aperçu de CV ses styles, ses images et ses polices en ligne', async ({
    page,
  }) => {
    await page.goto('/connexion')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Connexion')

    // Same frame as the application's previews: a `srcdoc` document inherits the page's policy.
    const font = readFileSync(
      new URL('../../cvip_cv_render/fonts/roboto/Roboto-Regular.ttf', import.meta.url),
    ).toString('base64')
    const pixel =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    const html = `<!doctype html><html lang="fr"><title>Aperçu</title><style>
      @font-face { font-family: "Probe"; src: url("data:font/ttf;base64,${font}") format("truetype") }
      p { color: rgb(1, 2, 3); font-family: "Probe" }
    </style><main><p>Texte</p><img src="data:image/png;base64,${pixel}" alt=""></main></html>`
    // Browser code is passed as text: this workspace compiles without the DOM types.
    await page.evaluate(`
      const frame = document.createElement('iframe')
      frame.title = 'Aperçu de test'
      frame.setAttribute('sandbox', '')
      frame.srcdoc = ${JSON.stringify(html)}
      document.querySelector('main').append(frame)
    `)

    const preview = page.frameLocator('iframe[title="Aperçu de test"]')
    await expect(preview.locator('p')).toHaveCSS('color', 'rgb(1, 2, 3)')
    await expect(preview.locator('img')).toHaveJSProperty('naturalWidth', 1)
    await expect
      .poll(() =>
        preview
          .locator('p')
          .evaluate(
            (p: { ownerDocument: { fonts: Iterable<{ status: string }> } }) =>
              [...p.ownerDocument.fonts][0]?.status,
          ),
      )
      .toBe('loaded')
  })
})
