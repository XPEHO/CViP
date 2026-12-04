/** `v-validity` directive: custom validity of a form field. */
import type { Directive } from 'vue'

/** `v-validity="message"`: the browser refuses to submit the form while the message is not empty. */
export const vValidity: Directive<HTMLInputElement, string> = {
  mounted: (el, { value }) => el.setCustomValidity(value),
  updated: (el, { value }) => el.setCustomValidity(value),
}
