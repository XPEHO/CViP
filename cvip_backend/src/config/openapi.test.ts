import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildOpenApiSpec } from './openapi.ts'

/** Operation as read by the access test. */
interface Operation {
  security?: unknown
  responses: Record<string, unknown>
}

const spec = buildOpenApiSpec() as {
  security: unknown
  paths: Record<string, Record<string, Operation>>
  components: { schemas: Record<string, unknown> }
}

const refs = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(refs)
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) =>
      key === '$ref' ? [String(item)] : refs(item),
    )
  }
  return []
}

test('la spec documente les routes de chaque référentiel', () => {
  for (const base of ['/skills', '/skill-levels', '/sectors', '/certifications']) {
    assert.ok(spec.paths[base]?.get, `GET ${base}`)
    assert.ok(spec.paths[base]?.post, `POST ${base}`)
    assert.ok(spec.paths[`${base}/{id}`]?.get, `GET ${base}/{id}`)
    assert.ok(spec.paths[`${base}/{id}`]?.patch, `PATCH ${base}/{id}`)
  }
  for (const base of ['/skills', '/sectors', '/certifications']) {
    assert.ok(spec.paths[`${base}/suggest`]?.get, `GET ${base}/suggest`)
    assert.ok(spec.paths[`${base}/{id}/merge`]?.post, `POST ${base}/{id}/merge`)
  }
  assert.ok(spec.paths['/skills/resolve']?.post)
  assert.ok(spec.paths['/skill-levels/order']?.put)
  assert.ok(spec.paths['/health']?.get)
})

test('les niveaux, non fusionnables, n’exposent ni autocomplétion ni fusion', () => {
  assert.equal(spec.paths['/skill-levels/suggest'], undefined)
  assert.equal(spec.paths['/skill-levels/{id}/merge'], undefined)
})

test('toutes les références $ref pointent vers un schéma existant', () => {
  const names = new Set(Object.keys(spec.components.schemas))
  const used = refs(spec)
  assert.ok(used.length > 0)
  for (const ref of used) {
    const name = ref.replace('#/components/schemas/', '')
    assert.ok(names.has(name), `schéma manquant : ${name}`)
  }
})

/** Description of the 403 response of an operation, or `undefined`. */
const forbidden = (path: string, method: string) =>
  (spec.paths[path]?.[method]?.responses[403] as { description?: string } | undefined)?.description

test('les référentiels exigent une session et leurs écritures un rôle RH ou administrateur', () => {
  assert.deepEqual(spec.security, [{ sessionCookie: [] }])
  assert.ok(spec.paths['/skills']!.get!.responses[401])
  assert.doesNotMatch(forbidden('/skills', 'get') ?? '', /FORBIDDEN/)
  assert.match(forbidden('/skills', 'post') ?? '', /RH, administrateurs/)
  assert.match(forbidden('/skill-levels/order', 'put') ?? '', /FORBIDDEN/)
  assert.doesNotMatch(forbidden('/skills/resolve', 'post') ?? '', /FORBIDDEN/)
  assert.deepEqual(spec.paths['/health']!.get!.security, [])
  assert.equal(spec.paths['/health']!.get!.responses[401], undefined)
})

test('la spec documente les comptes, les CV, les versions, les partages et la page publique', () => {
  const routes: [string, string][] = [
    ['post', '/auth/login'],
    ['get', '/auth/me'],
    ['patch', '/auth/me/password'],
    ['post', '/auth/logout'],
    ['get', '/users'],
    ['post', '/users'],
    ['patch', '/users/{id}'],
    ['post', '/users/{id}/reset-password'],
    ['get', '/consultants'],
    ['get', '/consultants/{id}/cv'],
    ['put', '/consultants/{id}/cv'],
    ['get', '/consultants/{id}/cv/preview'],
    ['post', '/consultants/{id}/cv/preview'],
    ['post', '/consultants/{id}/cv/confirm'],
    ['get', '/consultants/{id}/versions'],
    ['post', '/consultants/{id}/versions'],
    ['get', '/versions/{id}'],
    ['patch', '/versions/{id}'],
    ['post', '/versions/{id}/duplicate'],
    ['get', '/versions/{id}/preview'],
    ['get', '/versions/{id}/pdf'],
    ['get', '/versions/{id}/shares'],
    ['post', '/versions/{id}/shares'],
    ['get', '/shares'],
    ['patch', '/shares/{id}'],
    ['post', '/shares/{id}/recipients'],
    ['get', '/access-requests'],
    ['post', '/access-requests/{id}/accept'],
    ['post', '/access-requests/{id}/refuse'],
    ['get', '/p/{token}/access-request'],
    ['post', '/p/{token}/access-request'],
    ['post', '/shares/{id}/revoke'],
    ['post', '/share-recipients/{id}/revoke'],
    ['get', '/p/{token}'],
    ['post', '/p/{token}'],
    ['get', '/p/{token}/pdf'],
  ]
  for (const [method, path] of routes) assert.ok(spec.paths[path]?.[method], `${method} ${path}`)
})

test('les accès des routes suivent la table des droits', () => {
  for (const path of ['/auth/login', '/p/{token}', '/p/{token}/pdf']) {
    assert.deepEqual(spec.paths[path]!.get?.security ?? spec.paths[path]!.post!.security, [])
  }
  // With a temporary password, the own session stays reachable.
  assert.equal(forbidden('/auth/me', 'get'), undefined)
  assert.equal(forbidden('/auth/logout', 'post'), undefined)
  assert.match(
    forbidden('/consultants/{id}/versions', 'post') ?? '',
    /commerciaux, administrateurs/,
  )
  assert.match(forbidden('/versions/{id}/shares', 'get') ?? '', /managers/)
  assert.match(forbidden('/consultants/{id}/cv', 'get') ?? '', /consultant lui-même/)
})
