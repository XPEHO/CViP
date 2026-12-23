/** Preparation of a rendered CV for display in a sandboxed frame. */

/**
 * The same page with a focusable body: Chrome leaves a frame out of the tab order when its
 * document has nothing focusable, and a long CV could then not be scrolled from the keyboard.
 */
export const keyboardScrollable = (html: string): string =>
  html.replace(/<body(?=[\s>])/i, '<body tabindex="0"')

/** The same page laid on the one that shows it: no background, top margin nor scroll bar of its own. */
export const embedded = (html: string): string =>
  html.replace(
    /<\/head>/i,
    '<style>html,body{overflow:hidden;background:transparent!important}.cvip-desk{padding-top:0!important}</style></head>',
  )

/** Page of a CV with the content of another rendering of it, which comes without the fonts. */
export function withBodyOf(page: string, rendering: string): string {
  const [start, body] = [page.indexOf('<body'), rendering.indexOf('<body')]
  return start < 0 || body < 0 ? rendering : page.slice(0, start) + rendering.slice(body)
}
