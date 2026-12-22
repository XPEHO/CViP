import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import { cvContent, inDays, PREVIEW_HTML, user, version } from './support/data'

const ROUTES = {
  'GET /consultants/c1/cv': {
    json: { content: cvContent(), updated_at: inDays(-3), confirmed_at: null },
  },
  'POST /consultants/c1/cv/preview': { html: PREVIEW_HTML },
  'GET /consultants/c1/versions': { json: [] },
  'GET /skill-levels': { json: [] },
}

test.describe('Mon CV', () => {
  test('affiche l’en-tête et les cartes du CV maître', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mon CV')
    await expect(page.getByText('Espace consultant')).toBeVisible()
    await expect(page.getByText('Dernière mise à jour')).toBeVisible()
    for (const title of [
      'Identité & synthèse',
      'Expertise IA',
      'Expériences',
      'Langues',
      "Secteurs & centres d'intérêt",
    ]) {
      await expect(page.getByRole('group', { name: title })).toBeVisible()
    }
    await expect(page.getByRole('region', { name: 'Compétences' })).toContainText('Scrum')
    const training = page.getByRole('region', { name: 'Études & formations' })
    await expect(training).toContainText('Master fictif')
    await expect(page.getByLabel('Intitulé de poste')).toHaveValue('Product Owner')
    await expect(page.getByLabel("Années d'expérience")).toHaveValue('12')
  })

  test('enregistre le CV modifié et le confirme', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'PUT /consultants/c1/cv': ({ body }) => ({
          json: { content: (body as { content: unknown }).content, updated_at: inDays(0) },
        }),
      },
      '/mon-cv',
    )

    await page.getByLabel('Intitulé de poste').fill('Responsable produit')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('CV enregistré.')
    const saved = calls.find((call) => call.method === 'PUT')?.body as {
      content: { job_title: string }
    }
    expect(saved.content.job_title).toBe('Responsable produit')
  })

  test('déclare le CV encore à jour, sans l’enregistrer', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'POST /consultants/c1/cv/confirm': { json: { confirmed_at: inDays(0) } },
      },
      '/mon-cv',
    )

    await page.getByRole('button', { name: 'Mon CV est à jour' }).click()

    await expect(page.getByRole('status')).toHaveText('C’est noté : votre CV est à jour.')
    await expect(page.getByText(/À jour, confirmé le/)).toBeVisible()
    await expect(page.getByText('Dernière mise à jour')).toBeHidden()
    expect(calls.filter((call) => call.method === 'PUT')).toEqual([])
  })

  test('ne déclare pas à jour un CV modifié ailleurs depuis son ouverture, et le réaffiche', async ({
    page,
  }) => {
    let reads = 0
    const calls = await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv': () => ({
          json:
            ++reads === 1
              ? { content: cvContent(), updated_at: inDays(-3), confirmed_at: null }
              : {
                  content: { ...cvContent(), job_title: 'Intitulé posé par un autre' },
                  updated_at: inDays(-1),
                  confirmed_at: null,
                },
        }),
        'POST /consultants/c1/cv/confirm': {
          status: 409,
          json: {
            code: 'CV_CONFLICT',
            message:
              'Ce CV a été modifié depuis que vous l’avez ouvert. Relisez-le avant de continuer.',
          },
        },
      },
      '/mon-cv',
    )

    await page.getByRole('button', { name: 'Mon CV est à jour' }).click()

    await expect(page.getByRole('status')).toContainText('modifié depuis que vous l’avez ouvert')
    await expect(page.getByLabel('Intitulé de poste')).toHaveValue('Intitulé posé par un autre')
    await expect(page.getByText(/À jour, confirmé le/)).toBeHidden()
    expect(calls.find((call) => call.path === '/consultants/c1/cv/confirm')?.body).toEqual({
      updated_at: expect.any(String),
    })
    await expectNoA11yViolations(page)
  })

  test('demande de revérifier un CV confirmé il y a longtemps', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/cv': {
          json: { content: cvContent(), updated_at: inDays(-500), confirmed_at: inDays(-240) },
        },
      },
      '/mon-cv',
    )

    await expect(page.getByText(/Confirmé le .*, à revérifier/)).toBeVisible()
    await expect(page.getByText(/À jour, confirmé le/)).toBeHidden()
  })

  test('désactive « Mon CV est à jour » pendant la modification sans déplacer l’en-tête', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    const button = page.getByRole('button', { name: 'Mon CV est à jour' })
    const field = page.getByLabel('Intitulé de poste')
    await expect(button).toBeEnabled()
    const before = (await field.boundingBox())?.y

    await page.getByLabel('Intitulé de poste').fill('Responsable produit')

    await expect(button).toBeDisabled()
    expect((await field.boundingBox())?.y).toBe(before)
  })

  test('saisit l’expertise IA et classe une expérience comme antérieure', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'PUT /consultants/c1/cv': ({ body }) => ({
          json: { content: (body as { content: unknown }).content, updated_at: inDays(0) },
        }),
      },
      '/mon-cv',
    )

    await page.getByLabel("Usage professionnel de l'IA").fill('Revue de code assistée par IA.')
    await expect(page.getByLabel('Type')).toHaveValue('mission')
    await page.getByLabel('Type').selectOption({ label: 'Expérience antérieure' })
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('status')).toHaveText('CV enregistré.')
    const saved = calls.find((call) => call.method === 'PUT')?.body as {
      content: { ai_expertise: string; experiences: { kind: string }[] }
    }
    expect(saved.content.ai_expertise).toBe('Revue de code assistée par IA.')
    expect(saved.content.experiences[0]?.kind).toBe('previous')
  })

  test('demande confirmation avant de quitter le CV modifié sans l’enregistrer', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    const title = page.getByLabel('Intitulé de poste')
    await title.fill('Responsable produit')
    const link = page.getByRole('link', { name: 'Gérer les formations et certifications' })

    await link.click()
    const dialog = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Rester ici' })).toBeFocused()
    await expectNoA11yViolations(page)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/\/mon-cv$/)
    await expect(title).toHaveValue('Responsable produit')

    await link.click()
    await dialog.getByRole('button', { name: 'Ne pas enregistrer' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formations & certifications')
  })

  test('« Enregistrer et quitter » montre le champ à corriger au lieu de quitter', async ({
    page,
  }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    const years = page.getByLabel("Années d'expérience")
    await years.fill('-5')
    await page.getByRole('link', { name: 'Gérer les formations et certifications' }).click()
    const dialog = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })

    await dialog.getByRole('button', { name: 'Enregistrer et quitter' }).click()

    await expect(dialog).toBeHidden()
    await expect(years).toBeFocused()
    await expect(page).toHaveURL(/\/mon-cv$/)
  })

  test('redemande avant de quitter, même après un Échap répété', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    await page.getByLabel('Intitulé de poste').fill('Responsable produit')
    const dialog = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    const link = page.getByRole('link', { name: 'Gérer les formations et certifications' })

    for (let round = 0; round < 3; round += 1) {
      // A click made by a script: for the browser, the user has not acted since the last Escape.
      await link.dispatchEvent('click')
      await expect(dialog).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
    }
  })

  test('quitte le CV sans question quand rien n’a changé', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')

    await page.getByRole('link', { name: 'Gérer les formations et certifications' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formations & certifications')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('prévisualise le CV en grand en un clic, et le referme avec Échap', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    const preview = page.getByRole('button', { name: 'Prévisualiser en HTML' })
    const frame = page.locator('iframe[title="Aperçu de mon CV"]')

    await preview.click()
    await expect(page.getByRole('dialog', { name: 'Aperçu de mon CV' })).toBeVisible()
    await expect(frame).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(frame).toHaveCount(0)
    await expect(preview).toBeFocused()

    // Left open, so that the accessibility check of the fixture covers the dialog too.
    await preview.click()
    await expect(page.getByRole('button', { name: 'Fermer l’aperçu' })).toBeVisible()
  })

  test('prévisualise les modifications en cours, sans les enregistrer', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'POST /consultants/c1/cv/preview': ({ body }) => ({
          html: `<html lang="fr"><title>CV</title><h1>${(body as { content: { job_title: string } }).content.job_title}</h1></html>`,
        }),
      },
      '/mon-cv',
    )

    await page.getByLabel('Intitulé de poste').fill('Responsable produit')
    await page.getByRole('button', { name: 'Prévisualiser en HTML' }).click()

    const frame = page.frameLocator('iframe[title="Aperçu de mon CV"]')
    await expect(frame.getByRole('heading', { level: 1 })).toHaveText('Responsable produit')
    expect(calls.filter((call) => call.method === 'PUT')).toEqual([])
  })

  test('ne demande pas d’aperçu tant qu’un champ obligatoire est vide', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), ROUTES, '/mon-cv')
    const company = page.getByLabel('Entreprise ou client')

    await company.fill('')
    await page.getByRole('button', { name: 'Prévisualiser en HTML' }).click()

    await expect(company).toBeFocused()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(calls.filter((call) => call.path.endsWith('/cv/preview'))).toEqual([])
  })

  test('indique que le CV n’a encore été partagé avec personne', async ({ page }) => {
    await openAs(page, user('consultant'), ROUTES, '/mon-cv')

    const shares = page.getByRole('region', { name: 'À qui mon CV a été partagé' })
    await expect(shares).toContainText("Votre CV n'a encore été partagé avec personne.")
  })

  test('montre à qui le CV a été partagé, sans pouvoir révoquer', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      {
        ...ROUTES,
        'GET /consultants/c1/versions': {
          json: [version(), version({ id: 'v2', name: 'Brouillon interne', status: 'draft' })],
        },
        'GET /versions/v1/shares': {
          json: [
            {
              id: 's1',
              expires_at: inDays(20),
              allow_download: true,
              revoked_at: null,
              created_at: inDays(-10),
              recipients: [
                {
                  id: 'r1',
                  name: 'Alex Lecteur',
                  email: 'alex@client.example',
                  revoked_at: null,
                  views: 3,
                  downloads: 1,
                  last_viewed_at: inDays(-1),
                },
              ],
            },
          ],
        },
        'GET /versions/v2/shares': { json: [] },
      },
      '/mon-cv',
    )

    const shares = page.getByRole('region', { name: 'À qui mon CV a été partagé' })
    await expect(shares.getByRole('heading', { level: 3 })).toHaveText([
      'AO fictif — Client exemple',
    ])
    await expect(shares.getByText('Actif')).toBeVisible()
    const row = shares.getByRole('row', { name: /Alex Lecteur/ })
    await expect(row).toContainText('alex@client.example')
    await expect(row.getByRole('cell').nth(1)).toHaveText('3')
    await expect(shares.getByRole('button')).toHaveCount(0)
  })

  test('affiche l’erreur du serveur quand le CV ne se charge pas', async ({ page }) => {
    await openAs(
      page,
      user('consultant'),
      {
        'GET /consultants/c1/cv': {
          status: 404,
          json: { code: 'NOT_FOUND', message: 'CV introuvable.' },
        },
      },
      '/mon-cv',
    )

    await expect(page.getByRole('status')).toHaveText('CV introuvable.')
  })
})
