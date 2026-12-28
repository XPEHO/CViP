<script setup lang="ts">
/** Button that opens a menu of actions over the page, usable with the arrows, Home, End and Escape. */
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'
import type { Component, HTMLAttributes } from 'vue'
import { Ellipsis } from '@lucide/vue'

/** Action of a menu. */
export interface MenuAction {
  label: string
  icon?: Component
  /** Drawn in red: it removes or cuts something. */
  danger?: boolean
  disabled?: boolean
  run: () => unknown
}

defineProps<{
  /** Accessible name of the button and of the menu, e.g. « Actions, Enseigne Alpha ». */
  label: string
  actions: MenuAction[]
  /** Tooltip of the button, when it says more than its name. */
  hint?: string
  /** Classes of the button (Vue gives `false` when absent, not `undefined`); a discreet icon button when absent. */
  buttonClass?: HTMLAttributes['class']
  /** Wider than its actions ask, to stand out from the button it opens under. */
  wide?: boolean
}>()

/** Space kept between the menu, its button and the edges of the window, in pixels. */
const GAP = 4
const EDGE = 8

const open = ref(false)
const button = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const menuId = useId()

/** Puts the menu under its button, or above when the window has no room below. */
function place(): void {
  if (!button.value || !menu.value) return
  const anchor = button.value.getBoundingClientRect()
  const { width, height } = menu.value.getBoundingClientRect()
  const below = anchor.bottom + GAP
  const top =
    below + height > window.innerHeight - EDGE ? Math.max(EDGE, anchor.top - GAP - height) : below
  const left = Math.max(EDGE, Math.min(anchor.left, window.innerWidth - width - EDGE))
  menu.value.style.top = `${top}px`
  menu.value.style.left = `${left}px`
}

/** Enabled items of the open menu. */
const items = (): HTMLButtonElement[] => [
  ...(menu.value?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? []),
]

/** Closes the menu when the pointer goes down anywhere else. */
function onPointerDown(event: PointerEvent): void {
  const target = event.target as Node
  if (!menu.value?.contains(target) && !button.value?.contains(target)) close(false)
}

/** Listens to what moves or dismisses the open menu, or stops doing so. */
function listen(on: boolean): void {
  const method = on ? 'addEventListener' : 'removeEventListener'
  document[method]('pointerdown', onPointerDown as EventListener)
  window[method]('resize', place)
  window[method]('scroll', place, true)
}

/** Opens the menu, the focus on its first action from the keyboard, on the menu itself from the pointer: no action looks chosen. */
async function show(event: MouseEvent): Promise<void> {
  open.value = true
  await nextTick()
  // In the top layer: no scrolling frame or dialog can clip it.
  menu.value?.showPopover()
  place()
  // A click made by a key counts no press.
  const target = event.detail === 0 ? items()[0] : null
  ;(target ?? menu.value)?.focus()
  listen(true)
}

/** Closes the menu, giving the focus back to the button unless the user went elsewhere. */
function close(refocus = true): void {
  if (!open.value) return
  open.value = false
  listen(false)
  if (refocus) button.value?.focus()
}

/** Runs an action once the menu is closed, so that a dialog it opens gives the focus back to the button. */
function choose(action: MenuAction): void {
  close()
  action.run()
}

/** Moves the focus to the action under the pointer: only one action is ever highlighted. */
function focusUnder(event: PointerEvent): void {
  ;(event.currentTarget as HTMLButtonElement).focus()
}

/** Moves the focus in the menu, or closes it. */
function onKeydown(event: KeyboardEvent): void {
  const list = items()
  const at = list.indexOf(document.activeElement as HTMLButtonElement)
  const targets: Record<string, number> = {
    ArrowDown: (at + 1) % list.length,
    ArrowUp: at > 0 ? at - 1 : list.length - 1,
    Home: 0,
    End: list.length - 1,
  }
  if (event.key in targets) {
    event.preventDefault()
    // A sortable row around the menu also listens to the arrows.
    event.stopPropagation()
    list[targets[event.key]!]?.focus()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Tab') close()
}

onBeforeUnmount(() => listen(false))
</script>

<template>
  <button
    ref="button"
    type="button"
    :class="buttonClass || 'btn btn--icon'"
    aria-haspopup="menu"
    :aria-expanded="open"
    :aria-controls="open ? menuId : undefined"
    :aria-label="label"
    :title="hint ?? label"
    @click="open ? close() : show($event)"
  >
    <slot><Ellipsis aria-hidden="true" :size="18" /></slot>
  </button>
  <div
    v-if="open"
    :id="menuId"
    ref="menu"
    :class="['menu', { 'menu--wide': wide }]"
    role="menu"
    tabindex="-1"
    popover="manual"
    :aria-label="label"
    @keydown="onKeydown"
  >
    <button
      v-for="action in actions"
      :key="action.label"
      type="button"
      role="menuitem"
      tabindex="-1"
      :class="['menu__item', { 'menu__item--danger': action.danger }]"
      :disabled="action.disabled"
      @pointerenter="focusUnder($event)"
      @pointerleave="menu?.focus()"
      @click="choose(action)"
    >
      <component :is="action.icon" v-if="action.icon" aria-hidden="true" :size="16" />
      {{ action.label }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.menu {
  position: fixed;
  inset: auto;
  min-width: 13rem;
  max-width: calc(100vw - 1rem);
  max-height: calc(100vh - 1rem);
  margin: 0;
  padding: 0.375rem;
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-raised);
  // White wherever its button stands, a dark bar included.
  --color-focus: var(--color-primary);

  // It holds the focus while no action is pointed at.
  &:focus {
    outline: none;
  }

  &--wide {
    min-width: 15.3125rem;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    width: 100%;
    min-height: 2.5rem;
    padding: 0.375rem 0.6875rem;
    border: 0;
    border-radius: 0.375rem;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-weight: 600;
    text-align: left;
    cursor: pointer;

    svg {
      flex: none;
      color: var(--color-muted);
    }

    &:focus {
      background: var(--color-primary-soft);
    }

    &:disabled {
      background: none;
      color: var(--color-muted);
      cursor: not-allowed;
    }

    &--danger,
    &--danger svg {
      color: var(--color-danger);
    }
  }
}
</style>
