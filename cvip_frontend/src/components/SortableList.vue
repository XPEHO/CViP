<script setup lang="ts" generic="T">
/** List whose items change place: dragged by their `SortGrip`, or as a whole (`whole`), and moved with the arrow keys. */
import { computed, provide, ref } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import { SORTABLE, useSortable } from '@/composables/useSortable'

const props = withDefaults(
  defineProps<{
    items: readonly T[]
    /** Identity of an item, stable when it moves. */
    itemKey: (item: T) => string
    tag?: 'ul' | 'ol'
    /** The items follow one another in lines that wrap, as chips do. */
    wraps?: boolean
    /** The items have no handle: each one is dragged from anywhere. */
    whole?: boolean
    /** The order cannot change (reader, archived version). */
    locked?: boolean
  }>(),
  { tag: 'ul' },
)
const emit = defineEmits<{
  /** An item goes from a place to another; the parent changes its list (see `moveItem`). */
  move: [from: number, to: number]
}>()
defineSlots<{ default: (slot: { item: T; index: number }) => unknown }>()

const root = ref<ComponentPublicInstance | null>(null)
const sortable = useSortable({
  list: computed(() => (root.value?.$el as HTMLElement | undefined) ?? null),
  count: () => props.items.length,
  wraps: () => props.wraps,
  move: (from, to) => emit('move', from, to),
})
provide(SORTABLE, sortable)

/** Whether the items themselves are pressed and moved. */
const handled = computed(() => props.whole && !props.locked)

/** Follows a pointer pressed anywhere on an item without a handle. */
function onPress(event: PointerEvent, index: number): void {
  if (handled.value) sortable.press(event, index)
}

/** Moves an item without a handle with the arrow keys. */
function onKeydown(event: KeyboardEvent, index: number): void {
  const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key]
  if (!handled.value || step === undefined) return
  event.preventDefault()
  void sortable.shift(index, index + step)
}
</script>

<template>
  <!-- `css` off: only the moves are animated, an item removed disappears at once. -->
  <TransitionGroup ref="root" :tag="tag" name="sort" :css="false" class="sortable">
    <li
      v-for="(item, index) in items"
      :key="itemKey(item)"
      data-sort-item
      :class="{ 'sortable__item--whole': handled }"
      @pointerdown="onPress($event, index)"
      @keydown="onKeydown($event, index)"
    >
      <slot :item="item" :index="index" />
    </li>
  </TransitionGroup>
</template>

<style scoped lang="scss">
.sortable {
  margin: 0;
  padding: 0;
  list-style: none;
}

.sortable__item--whole {
  cursor: grab;
  // The finger drags the item instead of scrolling the page.
  touch-action: none;
  user-select: none;
}

.sort-move {
  transition: transform 0.19s ease-out;
}
</style>
