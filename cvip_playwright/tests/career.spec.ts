import type { Page } from '@playwright/test'
import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs, type MockRoutes } from './support/api'
import { cvContent, inDays, user } from './support/data'

/** Previous experience of the fictional CV. */
const previous = {
  kind: 'previous',
  company: 'Société fictive',
  title: 'Développeuse',
  start_date: '2019-09-01',
  end_date: '2021-08-01',
  description: 'Développement d’écrans.',
  skills: [],
}

/** Body of a save. */
type Saved = {
  content: {
    experiences: {
      kind: string
      company: string
      contract?: string
      end_date: string | null
    }[]
  }
}

/** API of the screen: the master CV with a mission and a previous experience, saved back as sent. */
const ROUTES: MockRoutes = {
  'GET /consultants/c1/cv': {
    json: {
      content: { ...cvContent(), experiences: [...cvContent().experiences, previous] },
      updated_at: inDays(-3),
    },
  },
  'PUT /consultants/c1/cv': ({ body }) => ({
    json: { content: (body as { content: unknown }).content, updated_at: inDays(0) },
  }),
  'GET /skills/suggest': { json: [] },
}

/** Opens the screen. */
const open = (page: Page, path = '/mon-cv/parcours') =>
  openAs(page, user('consultant'), ROUTES, path)

test.describe('Parcours', () => {
  test('sépare les missions XPEHO des expériences antérieures', async ({ page }) => {
    await open(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Parcours')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      /Missions XPEHO/,
      /Expériences antérieures/,
    ])
    const [viewport, width] = await page.evaluate<number[]>(
      '[innerWidth, document.documentElement.scrollWidth]',
    )
    expect(width).toBeLessThanOrEqual(viewport!)
  })

  test('indique « Alternance » sur une expérience antérieure et l’enregistre', async ({ page }) => {
    const calls = await open(page)

    await page.getByRole('button', { name: /^Développeuse, Société fictive/ }).click()
    await page.getByLabel('Alternance ou stage (facultatif)').selectOption({ label: 'Alternance' })
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('CV enregistré')).toBeVisible()
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.experiences[1]).toMatchObject({
      contract: 'apprenticeship',
      end_date: '2021-08-01',
    })
  })

  test('ouvre l’expérience demandée par l’adresse', async ({ page }) => {
    await open(page, '/mon-cv/parcours?experience=1')

    await expect(page.getByRole('textbox', { name: 'Entreprise' })).toHaveValue('Société fictive')
  })

  test('supprime une expérience après confirmation', async ({ page }) => {
    const calls = await open(page)

    await page.getByRole('button', { name: /^Développeuse, Société fictive/ }).click()
    await page.getByRole('button', { name: 'Supprimer cette expérience' }).click()
    const dialog = page.getByRole('dialog', { name: 'Supprimer cette expérience ?' })
    await expect(dialog).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: /Supprimer/ }).click()

    await expect(page.getByRole('button', { name: /Société fictive/ })).toHaveCount(0)
    const saved = calls.findLast((call) => call.method === 'PUT')?.body as Saved
    expect(saved.content.experiences.map((e) => e.company)).toEqual(['Client A'])
  })
})
