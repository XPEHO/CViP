/** Recovery of a tab left open across a deployment, whose view files no longer exist on the server. */
import type { Router } from 'vue-router'
import { isServerReachable } from '@/api/core/http-client'

/** Messages of a failed dynamic import in Chromium, Firefox and WebKit, and of a failed Vite CSS preload. */
const CHUNK_ERROR =
  /dynamically imported module|Importing a module script failed|not a valid JavaScript MIME type|Unable to preload CSS/i

const STORAGE_KEY = 'cvip:stale-chunk'

/** What the recovery asks of the browser. */
interface Browser {
  load: (path: string) => void
  isReachable: () => Promise<boolean>
}

/** The real browser, replaced by fakes in the tests. */
const realBrowser: Browser = {
  load: (path) => globalThis.location.assign(path),
  isReachable: isServerReachable,
}

/** Makes `router` load the target page from the server when the files of its view are gone. */
export function reloadOnStaleChunk(
  router: Router,
  { load, isReachable }: Browser = realBrowser,
): void {
  // Address this document was reloaded for: failing again there would loop. Read once per document,
  // so a reload the user cancels (unsaved changes) does not count and can be asked for again.
  let reloadedFor = sessionStorage.getItem(STORAGE_KEY)
  sessionStorage.removeItem(STORAGE_KEY)
  router.onError(async (error: unknown, to) => {
    if (!(error instanceof Error) || !CHUNK_ERROR.test(error.message)) return
    if (reloadedFor === to.fullPath) return
    // Offline, the reload would replace the application with the error page of the browser.
    if (!(await isReachable())) return
    sessionStorage.setItem(STORAGE_KEY, to.fullPath)
    load(router.resolve(to.fullPath).href)
  })
  router.afterEach((_to, _from, failure) => {
    if (!failure) reloadedFor = null
  })
}
