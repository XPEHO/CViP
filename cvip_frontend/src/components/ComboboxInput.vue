<script setup lang="ts">
/** Text field with a list of suggestions (ARIA combobox): a suggestion fills the field, free text stays allowed. */
import { computed, ref } from 'vue'
import type { ComboboxOption } from '@/utils/combobox-option'
// The browser refuses to submit the form while the field carries a message.
import { vValidity } from '@/utils/validity'

const props = withDefaults(
  defineProps<{
    /** Id of the field, targeted by its `<label for>`. */
    id: string
    /** Suggestions for a trimmed, non-empty query. */
    suggest: (query: string) => Promise<(string | ComboboxOption)[]>
    required?: boolean
    placeholder?: string
    /** Custom validity message of the field; empty when valid. */
    validity?: string
    /** Id of the text describing the field (hint or error). */
    describedBy?: string
  }>(),
  { required: false, placeholder: undefined, validity: '', describedBy: undefined },
)
const value = defineModel<string>({ required: true })

const options = ref<ComboboxOption[]>([])
const open = ref(false)
/** Index of the highlighted option, -1 when none. */
const active = ref(-1)
// Answers can arrive out of order while typing: only the latest request may fill the list.
let latestRequest = 0

const listId = computed(() => `${props.id}-suggestions`)

/** Id of an option, referenced by `aria-activedescendant`. */
function optionId(index: number): string {
  return `${props.id}-option-${index}`
}

/** Closes the list, keeping the typed text. */
function close(): void {
  open.value = false
  active.value = -1
}

/** Fetches the suggestions of a query; without an answer the field simply stays free text. */
async function refresh(query: string): Promise<void> {
  const request = ++latestRequest
  const trimmed = query.trim()
  let found: (string | ComboboxOption)[] = []
  if (trimmed) {
    try {
      found = await props.suggest(trimmed)
    } catch {
      // No suggestion: the field stays free text.
    }
  }
  if (request !== latestRequest) return
  options.value = found.map((option) => (typeof option === 'string' ? { value: option } : option))
  active.value = -1
  open.value = found.length > 0
}

/** Puts an option in the field and closes the list. */
function choose(index: number): void {
  const option = options.value[index]
  if (option !== undefined) value.value = option.value
  close()
}

/** Updates the model, then the suggestions. */
function onInput(event: Event): void {
  // The model only reflects the new text once the parent has updated it: use the typed text.
  const typed = (event.target as HTMLInputElement).value
  value.value = typed
  void refresh(typed)
}

/** Down arrow: opens the list (fetching it when empty), or highlights the next option. */
function onArrowDown(): void {
  const count = options.value.length
  if (open.value) active.value = (active.value + 1) % count
  else if (count > 0) open.value = true
  else void refresh(value.value)
}

/** Keys handled while the list is open, each returning whether it acted. */
const openListKeys: Record<string, () => boolean> = {
  ArrowUp: () => {
    const count = options.value.length
    active.value = active.value <= 0 ? count - 1 : active.value - 1
    return true
  },
  // Only while an option is highlighted: otherwise Enter submits the form as usual.
  Enter: () => {
    if (active.value < 0) return false
    choose(active.value)
    return true
  },
  Escape: () => {
    close()
    return true
  },
}

/** Keyboard of the ARIA combobox pattern: arrows move, Enter chooses, Escape closes. */
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    onArrowDown()
    return
  }
  const handler = openListKeys[event.key]
  if (open.value && handler?.()) event.preventDefault()
}
</script>

<template>
  <div class="combobox">
    <input
      :id="id"
      v-validity="validity"
      :value="value"
      type="text"
      role="combobox"
      autocomplete="off"
      aria-autocomplete="list"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="open && active >= 0 ? optionId(active) : undefined"
      :required="required"
      :placeholder="placeholder"
      :aria-invalid="validity ? true : undefined"
      :aria-describedby="describedBy"
      @input="onInput"
      @keydown="onKeydown"
      @blur="close"
    />
    <!-- mousedown.prevent keeps the focus in the field, so its blur does not close the list before the click. -->
    <ul v-show="open" :id="listId" role="listbox" aria-label="Suggestions" class="combobox__list">
      <li
        v-for="(option, i) in options"
        :id="optionId(i)"
        :key="option.value"
        role="option"
        :aria-selected="i === active"
        :class="['combobox__option', { 'combobox__option--active': i === active }]"
        @mousedown.prevent
        @click="choose(i)"
      >
        {{ option.value
        }}<span v-if="option.detail" class="combobox__detail">{{ ' ' + option.detail }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.combobox {
  position: relative;

  input {
    width: 100%;
  }
}

.combobox__list {
  position: absolute;
  z-index: 10;
  inset-inline: 0;
  top: calc(100% + 0.25rem);
  max-height: 15rem;
  margin: 0;
  padding: 0.25rem;
  overflow-y: auto;
  list-style: none;
  background: var(--color-surface);
  border: 1px solid var(--color-border-input);
  border-radius: var(--radius-sm);
  box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 12%);
}

.combobox__detail {
  color: var(--color-muted);
  font-size: 0.8125rem;
  font-weight: 400;
}

.combobox__option {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: 0.75rem;
  min-height: 2.75rem;
  padding: 0 0.75rem;
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:hover,
  &--active {
    background: var(--color-primary-soft);
    color: var(--color-primary-hover);
  }

  // The highlight is not left to colour alone.
  &--active {
    font-weight: 700;
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
}
</style>
