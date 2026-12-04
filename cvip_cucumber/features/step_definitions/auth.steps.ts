/** Steps that sign the scenario in as a role, or leave it without session, and login attempts. */
import assert from 'node:assert/strict'
import { Given, Then, When } from '@cucumber/cucumber'
import { callApi, randomClientAddress } from '../support/http.ts'
import { signInAdministrator, signInAs } from '../support/session.ts'
import type { CvipWorld } from '../support/world.ts'
import { fieldOf } from '../support/world.ts'

/** Signs in with the temporary password of an account created earlier, from the given client address. */
async function loginWithTemporary(world: CvipWorld, name: string, client: string): Promise<void> {
  world.response = await callApi('POST', '/auth/login', {
    body: {
      email: world.valueOf(name, 'email'),
      password: world.valueOf(name, 'temporary_password'),
    },
    client,
  })
  world.token = world.response.session
}

Given('je suis connecté en tant qu’administrateur', async function (this: CvipWorld) {
  this.token = await signInAdministrator()
})

Given('je suis connecté en tant que {string}', async function (this: CvipWorld, roleName: string) {
  this.token = await signInAs(roleName, this.tag, this.client)
})

Given('je ne suis pas connecté', function (this: CvipWorld) {
  this.token = undefined
})

Given('je garde cette session sous le nom {string}', function (this: CvipWorld, name: string) {
  if (!this.token) throw new Error('Aucune session à garder.')
  this.sessions.set(name, this.token)
})

Given('je reprends la session {string}', function (this: CvipWorld, name: string) {
  const token = this.sessions.get(name)
  if (!token) throw new Error(`Aucune session « ${name} » n'a été gardée.`)
  this.token = token
})

When(
  'je me connecte avec le mot de passe provisoire de {string}',
  async function (this: CvipWorld, name: string) {
    await loginWithTemporary(this, name, this.client)
  },
)

When(
  'je me connecte avec le mot de passe provisoire de {string} depuis une autre adresse',
  async function (this: CvipWorld, name: string) {
    await loginWithTemporary(this, name, randomClientAddress())
  },
)

When(
  'je me trompe {int} fois de mot de passe pour {string}',
  async function (this: CvipWorld, count: number, name: string) {
    for (let i = 1; i <= count; i++) {
      this.response = await callApi('POST', '/auth/login', {
        body: { email: this.valueOf(name, 'email'), password: `Faux-${this.tag}-${i}` },
        client: this.client,
      })
    }
  },
)

When(
  'un autre site fait envoyer au navigateur la connexion de {string}',
  async function (this: CvipWorld, name: string) {
    this.response = await callApi('POST', '/auth/login', {
      body: {
        email: this.valueOf(name, 'email'),
        password: this.valueOf(name, 'temporary_password'),
      },
      client: this.client,
      site: 'cross-site',
    })
  },
)

Then(
  'la session est posée dans un cookie HttpOnly et SameSite=Strict, absent du corps',
  function (this: CvipWorld) {
    const cookie = this.response.setCookies.find((c) => c.startsWith('cvip_session=')) ?? ''
    assert.match(cookie, /; HttpOnly/i)
    assert.match(cookie, /; SameSite=Strict/i)
    assert.equal(fieldOf(this.response.body, 'token'), undefined)
  },
)
