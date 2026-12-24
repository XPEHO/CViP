/** Values typed in a window, taken again each time it opens. */
import { reactive, watch } from 'vue'

/** Form of a window: `initial` gives the values it opens with. */
export function useDialogForm<T extends object>(open: () => boolean, initial: () => T) {
  const form = reactive(initial())
  watch(open, (opened) => {
    if (opened) Object.assign(form, initial())
  })
  return form
}
