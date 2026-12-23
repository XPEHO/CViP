/** Steps of the public pages of the personal links: password form, shared CV and PDF, as a client's browser sees them. */
import { Then, When } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import { callPage, randomClientAddress } from '../support/http.ts'
import type { CvipWorld } from '../support/world.ts'

/** Public path of the link of the recipient `index` (from 1) of a share created earlier. */
const linkOf = (world: CvipWorld, share: string, index: number) =>
  `/p/${world.valueOf(share, `recipients.${index - 1}.path`).replace(/^\/p\//, '')}`

When(
  'le destinataire {int} de {string} ouvre son lien',
  async function (this: CvipWorld, index: number, share: string) {
    await this.visit(linkOf(this, share, index))
  },
)

When(
  'le destinataire {int} de {string} ouvre le PDF de son lien',
  async function (this: CvipWorld, index: number, share: string) {
    await this.visit(`${linkOf(this, share, index)}/pdf`)
  },
)

When(
  'le destinataire {int} de {string} saisit son mot de passe',
  async function (this: CvipWorld, index: number, share: string) {
    const password = this.valueOf(share, `recipients.${index - 1}.password`)
    await this.visit(linkOf(this, share, index), { password })
  },
)

When(
  'le destinataire {int} de {string} saisit son mot de passe depuis un autre appareil',
  async function (this: CvipWorld, index: number, share: string) {
    const password = this.valueOf(share, `recipients.${index - 1}.password`)
    this.page = await callPage(linkOf(this, share, index), {
      form: { password },
      client: randomClientAddress(),
    })
  },
)

When(
  'le destinataire {int} de {string} saisit le mot de passe {string}',
  async function (this: CvipWorld, index: number, share: string, password: string) {
    await this.visit(linkOf(this, share, index), { password })
  },
)

When(
  'depuis le lien {int} de {string}, {string} demande un accès avec l’adresse {string}',
  async function (this: CvipWorld, index: number, share: string, name: string, email: string) {
    await this.visit(`${linkOf(this, share, index)}/access-request`, {
      name,
      email: this.fill(email),
      company: 'Société fictive',
    })
  },
)

When('quelqu’un ouvre la page {string}', async function (this: CvipWorld, path: string) {
  await this.visit(this.fill(path))
})

Then('la page répond avec le statut {int}', function (this: CvipWorld, status: number) {
  assert.equal(this.page.status, status, this.page.text.slice(0, 300))
})

Then('la page contient {string}', function (this: CvipWorld, text: string) {
  assert.ok(this.page.text.includes(this.fill(text)), `La page devrait contenir « ${text} »`)
})

Then('la page ne contient pas {string}', function (this: CvipWorld, text: string) {
  assert.ok(
    !this.page.text.includes(this.fill(text)),
    `La page ne devrait pas contenir « ${text} »`,
  )
})

Then('la page est un PDF', function (this: CvipWorld) {
  assert.equal(this.page.status, 200)
  assert.equal(this.page.contentType, 'application/pdf')
  assert.ok(this.page.text.startsWith('%PDF-'), 'Le contenu devrait être un PDF')
})
