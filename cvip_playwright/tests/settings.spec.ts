import { expect, expectNoA11yViolations, test } from './support/fixtures'
import { openAs } from './support/api'
import { user } from './support/data'

test.describe('réglages', () => {
  test('l’administrateur change le délai de mise à jour des CV', async ({ page }) => {
    const calls = await openAs(
      page,
      user('admin'),
      { 'PATCH /settings': { json: { stale_after_days: 90, retention_days: 30 } } },
      '/reglages',
    )

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Réglages')
    await page.getByLabel('Délai, en jours').fill('90')
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Enregistrer' }).first().click()

    await expect
      .poll(() => calls.find((call) => call.method === 'PATCH')?.body)
      .toEqual({
        stale_after_days: 90,
      })
  })

  test('une valeur refusée dit pourquoi elle ne s’enregistre pas', async ({ page }) => {
    await openAs(page, user('admin'), {}, '/reglages')

    await page.getByLabel('Délai, en jours').fill('0')
    await expect(page.getByText('Saisissez un nombre entier de jours')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Enregistrer' }).first()).toBeDisabled()
  })

  test('les RH n’ont pas accès aux réglages', async ({ page }) => {
    await openAs(page, user('hr'), { 'GET /consultants': { json: [] } }, '/reglages')

    await expect(page).toHaveURL(/\/consultants$/)
  })
})
