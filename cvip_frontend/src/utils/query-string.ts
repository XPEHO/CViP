/** Query string of the API calls that filter a list. */

/** Path followed by the filters that are set; empty and undefined ones are left out. */
export function withQuery(path: string, filters: object): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}
