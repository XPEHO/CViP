import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../app.ts'
import type { AppServices } from '../composition.ts'
import { buildOpenApiSpec } from '../config/openapi.ts'

/** Express layer, as far as this test reads it. */
interface Layer {
  /** Set by Express on a layer mounted at the root. */
  slash: boolean
  matchers: ((path: string) => false | { path: string })[]
  route?: { path: string; methods: Record<string, boolean> }
  handle: { stack?: Layer[] }
}

/** Routes served by the app without belonging to the API contract. */
const UNDOCUMENTED = new Set(['get /api-docs.json'])

test('chaque route montée par l’application est documentée dans la spec OpenAPI', () => {
  const spec = buildOpenApiSpec() as { paths: Record<string, Record<string, unknown>> }
  const documented = new Set(
    Object.entries(spec.paths).flatMap(([path, operations]) =>
      Object.keys(operations).map((method) => `${method} ${path}`),
    ),
  )
  // Express 5 keeps no mount path, only a matcher: a mount prefix is found by probing the documented prefixes.
  const prefixes = new Set(
    Object.keys(spec.paths).flatMap((path) => {
      const segments = path.split('/').slice(1)
      return segments.map((_, i) => `/${segments.slice(0, i + 1).join('/')}`)
    }),
  )
  /** Mount prefix of a router layer, `''` at the root, or `null` when no documented prefix matches. */
  const mountOf = (layer: Layer): string | null => {
    if (layer.slash) return ''
    const matcher = layer.matchers[0]
    if (!matcher) return null
    for (const prefix of prefixes) {
      const match = matcher(`${prefix}/__probe__`)
      if (match && match.path === prefix) return prefix
    }
    return null
  }

  const served: string[] = []
  const unmounted: string[] = []
  /** Collects `method /path` of every route below a stack, OpenAPI style (`{id}`). */
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) {
        // A router's own `/` is served at its mount path (`/skills/` as `/skills`).
        const path = `${prefix}${layer.route.path}`
          .replace(/(.)\/$/, '$1')
          .replace(/:(\w+)/g, '{$1}')
        for (const method of Object.keys(layer.route.methods)) served.push(`${method} ${path}`)
      } else if (layer.handle.stack) {
        const mount = mountOf(layer)
        if (mount === null) unmounted.push(`${prefix} (routeur ${unmounted.length + 1})`)
        else walk(layer.handle.stack, `${prefix}${mount}`)
      }
    }
  }
  // The routes are only listed: no service is ever called.
  walk((createApp({} as AppServices) as unknown as { router: { stack: Layer[] } }).router.stack, '')

  assert.deepEqual(unmounted, [], 'routeur monté sous un préfixe absent de la spec')
  assert.ok(
    served.length > 30,
    `seulement ${served.length} routes trouvées : le parcours ne lit plus Express`,
  )
  const missing = served.filter((route) => !documented.has(route) && !UNDOCUMENTED.has(route))
  assert.deepEqual(missing, [], 'routes absentes de config/openapi.ts')
})
