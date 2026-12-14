/** Administration calls shared by the referentials (skills, levels, certifications, sectors). */
import { request } from '../core/http-client'

/** Item of a referential, as returned by the API; a merged duplicate points to its canonical item. */
export interface ReferentialItem {
  id: string
  active: boolean
  merged_into_id?: string | null
}

/** Administration operations of a referential; `merge` only exists for the referentials with duplicates. */
export interface ReferentialAdminApi<T extends ReferentialItem, V> {
  /** Whole referential, disabled items (and merged duplicates) included. */
  list: () => Promise<T[]>
  create: (values: V) => Promise<T>
  /** Edits an item, or disables or enables it. */
  update: (id: string, values: Partial<V> | { active: boolean }) => Promise<T>
  /** Merges a duplicate into the target, which takes over its usages in the CVs; returns the target. */
  merge?: (id: string, targetId: string) => Promise<T>
}

/** Administration calls of the referential served at `path` (`/sectors`). */
export function referentialApi<T extends ReferentialItem, V>(
  path: string,
  { mergeable }: { mergeable: boolean },
): ReferentialAdminApi<T, V> {
  return {
    list: () => request(mergeable ? `${path}?include_merged=true` : path),
    create: (values) => request(path, { method: 'POST', body: JSON.stringify(values) }),
    update: (id, values) =>
      request(`${path}/${id}`, { method: 'PATCH', body: JSON.stringify(values) }),
    ...(mergeable
      ? {
          merge: (id: string, targetId: string): Promise<T> =>
            request(`${path}/${id}/merge`, {
              method: 'POST',
              body: JSON.stringify({ target_id: targetId }),
            }),
        }
      : {}),
  }
}
