/** Vitest setup: what jsdom lacks and the components rely on. */
import { config } from '@vue/test-utils'

// jsdom has no modal dialogs: opening and closing toggle the `open` attribute, as a browser does.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute('open', '')
}
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.removeAttribute('open')
}

// Nor popovers: jsdom hides them (hence never focusable) and has no way to show them.
HTMLElement.prototype.showPopover = function showPopover(this: HTMLElement) {
  this.removeAttribute('popover')
}

// The sortable lists must be real lists in the tests: by default, this one is replaced by a stub.
config.global.stubs = { ...config.global.stubs, TransitionGroup: false }

// No layout either: nothing is resized, scrolled nor animated.
/** Does nothing. */
const ignore = () => undefined
globalThis.ResizeObserver = class {
  observe = ignore
  unobserve = ignore
  disconnect = ignore
}
Element.prototype.scrollIntoView = function scrollIntoView() {}
globalThis.matchMedia = (query: string) => ({ matches: false, media: query }) as MediaQueryList
