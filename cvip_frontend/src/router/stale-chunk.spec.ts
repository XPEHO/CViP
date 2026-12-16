import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import { reloadOnStaleChunk } from './stale-chunk'

/** A freshly loaded document, whose `/clients` view fails to load with the given message. */
function openDocument(message: string, reachable = true) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => null } },
      { path: '/clients', component: () => Promise.reject(new TypeError(message)) },
    ],
  })
  const load = vi.fn<(path: string) => void>()
  reloadOnStaleChunk(router, { load, isReachable: () => Promise.resolve(reachable) })
  return { router, load }
}

/** Navigates to `path` and waits for what a failure triggers. */
async function visit(router: Router, path: string) {
  await router.push(path).catch(() => undefined)
  await flushPromises()
}

const MISSING = 'Failed to fetch dynamically imported module'

describe('reloadOnStaleChunk', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  it.each([
    'Failed to fetch dynamically imported module: http://localhost/assets/ClientsView-abc.js',
    'error loading dynamically imported module',
    'Importing a module script failed.',
    "'text/html' is not a valid JavaScript MIME type.",
    'Unable to preload CSS for /assets/ClientsView-abc.css',
  ])('recharge la page visée sur « %s »', async (message) => {
    const { router, load } = openDocument(message)

    await visit(router, '/clients?q=a')

    expect(load).toHaveBeenCalledExactlyOnceWith('/clients?q=a')
  })

  it('ne recharge pas sur une autre erreur', async () => {
    const { router, load } = openDocument('Cannot read properties of undefined')

    await visit(router, '/clients')

    expect(load).not.toHaveBeenCalled()
  })

  it('ne recharge pas quand le serveur ne répond pas : la page en cours reste affichée', async () => {
    const { router, load } = openDocument(MISSING, false)

    await visit(router, '/clients')

    expect(load).not.toHaveBeenCalled()
  })

  it('propose de nouveau le rechargement quand le précédent a été annulé', async () => {
    const { router, load } = openDocument(MISSING)

    await visit(router, '/clients')
    // Still the same document: the browser asked about unsaved changes and the user stayed.
    await visit(router, '/clients')

    expect(load).toHaveBeenCalledTimes(2)
  })

  it('ne recharge pas la même adresse depuis la page déjà rechargée, pour ne pas boucler', async () => {
    await visit(openDocument(MISSING).router, '/clients')
    const reloaded = openDocument(MISSING)

    await visit(reloaded.router, '/clients')

    expect(reloaded.load).not.toHaveBeenCalled()
  })

  it('recharge de nouveau cette adresse après une navigation réussie dans la page rechargée', async () => {
    await visit(openDocument(MISSING).router, '/clients')
    const reloaded = openDocument(MISSING)

    await visit(reloaded.router, '/')
    await visit(reloaded.router, '/clients')

    expect(reloaded.load).toHaveBeenCalledOnce()
  })
})
