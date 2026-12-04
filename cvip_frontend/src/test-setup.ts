/** Vitest setup: what jsdom lacks and the components rely on. */

// jsdom has no modal dialogs: opening and closing toggle the `open` attribute, as a browser does.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute('open', '')
}
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.removeAttribute('open')
}
