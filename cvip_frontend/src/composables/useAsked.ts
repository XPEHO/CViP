/** Runs what the address asks a page to do (`?faire=…&cible=…`), once it is ready, then takes it out of the address. */
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/** `run` receives what is asked and its target; `ready` holds it back until the page has read what it needs. */
export function useAsked(
  run: (what: string, target: string | undefined) => unknown,
  ready: () => boolean = () => true,
): void {
  const route = useRoute()
  const router = useRouter()
  /** Screen of the current address. */
  const screen = () => route.matched.at(-1)?.components?.default
  /** Screen that asked: the watcher must not answer for the next one while this one leaves. */
  const own = screen()

  watch(
    () => [route.query.faire, ready()] as const,
    async ([what, isReady]) => {
      if (typeof what !== 'string' || !isReady || screen() !== own) return
      const { faire: _, cible, ...query } = route.query
      // Out of the address first: « Back » or a reload must not ask again.
      await router.replace({ query, hash: route.hash })
      run(what, typeof cible === 'string' ? cible : undefined)
    },
    { immediate: true },
  )
}
