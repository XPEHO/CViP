<script setup lang="ts">
/** Handle of an item of a `SortableList`: dragged, moved with the arrow keys, or clicked for the menu of the moves. */
import { computed, inject } from 'vue'
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, GripVertical } from '@lucide/vue'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import { SORTABLE } from '@/composables/useSortable'

const props = defineProps<{
  /** What the item is called, e.g. « Compétences ». */
  label: string
  /** Place of the item in its list. */
  index: number
}>()

const sortable = inject(SORTABLE)!
const last = computed(() => sortable.count.value - 1)

const actions = computed<MenuAction[]>(() => {
  const { index } = props
  const top = index === 0
  const bottom = index === last.value
  return [
    { label: 'Monter', icon: ArrowUp, disabled: top, run: () => sortable.shift(index, index - 1) },
    {
      label: 'Descendre',
      icon: ArrowDown,
      disabled: bottom,
      run: () => sortable.shift(index, index + 1),
    },
    {
      label: 'Mettre en premier',
      icon: ArrowUpToLine,
      disabled: top,
      run: () => sortable.shift(index, 0),
    },
    {
      label: 'Mettre en dernier',
      icon: ArrowDownToLine,
      disabled: bottom,
      run: () => sortable.shift(index, last.value),
    },
  ]
})

/** Starts a drag, except from the open menu, which is inside the handle for the browser. */
function onPress(event: PointerEvent): void {
  if ((event.target as Element).closest('[role=menu]')) return
  // A disabled form silences the button, not the press heard around it.
  if ((event.currentTarget as Element).querySelector('button:disabled')) return
  sortable.press(event, props.index)
}

/** Moves the item with the arrow keys. */
async function onKeydown(event: KeyboardEvent): Promise<void> {
  const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]
  if (step === undefined) return
  event.preventDefault()
  await sortable.shift(props.index, props.index + step)
}
</script>

<template>
  <span data-sort-grip class="grip" @pointerdown="onPress" @keydown="onKeydown">
    <ActionMenu
      :label="`Déplacer ${label}`"
      hint="Glissez pour déplacer, ou cliquez"
      :actions="actions"
      button-class="grip__button"
    >
      <GripVertical aria-hidden="true" :size="18" />
    </ActionMenu>
  </span>
</template>

<style scoped lang="scss">
.grip {
  display: inline-flex;
  flex: none;

  :deep(.grip__button) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 2.25rem;
    padding: 0;
    border: 0;
    border-radius: 0.375rem;
    background: none;
    color: #75839a;
    cursor: grab;
    // The finger drags the item instead of scrolling the page.
    touch-action: none;

    &:hover {
      background: #e8edf5;
      color: var(--color-text);
    }
  }
}
</style>
