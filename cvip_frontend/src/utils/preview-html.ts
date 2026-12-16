/** Preparation of a rendered CV for display in a sandboxed frame. */

/**
 * The same page with a focusable body: Chrome leaves a frame out of the tab order when its
 * document has nothing focusable, and a long CV could then not be scrolled from the keyboard.
 */
export const keyboardScrollable = (html: string): string =>
  html.replace(/<body(?=[\s>])/i, '<body tabindex="0"')
