/** Scrolling of the page to one of its elements. */

/** Scrolls to an element, at once for people who asked their system for less motion. */
export function scrollToElement(
  element: Element | null | undefined,
  block: ScrollLogicalPosition,
): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  element?.scrollIntoView({ block, behavior: calm ? 'auto' : 'smooth' })
}
