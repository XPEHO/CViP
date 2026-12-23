/** Reordering of a list by dragging its items; the list and its handles share it through `SORTABLE`. */
import { computed, nextTick, onBeforeUnmount } from 'vue'
import type { ComputedRef, InjectionKey, Ref } from 'vue'
import { useAnnouncer } from '@/composables/useAnnouncer'

/** What a list offers to the handles of its items. */
export interface Sortable {
  /** Number of items. */
  count: ComputedRef<number>
  /** Starts following a pointer pressed on the item at `index`. */
  press: (event: PointerEvent, index: number) => void
  /** Moves the item at `index` to the place `to`, keeping the focus on it. */
  shift: (index: number, to: number) => Promise<void>
}

/** Key under which a list gives itself to its handles. */
export const SORTABLE: InjectionKey<Sortable> = Symbol('sortable')

/** Attribute that marks an item of a list. */
export const ITEM = 'data-sort-item'

/** Distance from which a press becomes a drag, in pixels. */
const THRESHOLD = 5
/** Distance from the list beyond which a drop does nothing, in pixels. */
const REACH = 70
/** Height of the zones that scroll near the edges, and the scroll of each move, in pixels. */
const EDGE = 50
const SCROLL_STEP = 14
/** Thickness of the bar that shows where the item will land, in pixels. */
const BAR = 4

/** Drag under way. */
interface Drag {
  /** Pointer that drags: the other fingers are ignored. */
  pointer: number
  index: number
  item: HTMLElement
  /** Where the pointer went down. */
  x: number
  y: number
  lastY: number
  /** Drawn once the pointer has really moved. */
  shown: { ghost: HTMLElement; bar: HTMLElement; dx: number; dy: number } | null
  /** Place the item would take, counted before it leaves its own; `null` when too far. */
  slot: number | null
}

/** Settings of a sortable list. */
interface SortableOptions {
  /** Element whose children are the items. */
  list: Ref<HTMLElement | null>
  count: () => number
  /** Items laid out in lines that wrap, rather than one under the other. */
  wraps: () => boolean
  move: (from: number, to: number) => void
}

/** Copy of an item that follows the pointer, without what must stay unique in a page. */
function ghostOf(item: HTMLElement, width: number): HTMLElement {
  const ghost = item.cloneNode(true) as HTMLElement
  for (const element of [ghost, ...ghost.querySelectorAll('[id], [name]')]) {
    element.removeAttribute('id')
    element.removeAttribute('name')
  }
  ghost.removeAttribute(ITEM)
  ghost.classList.add('sort-ghost')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.style.width = `${width}px`
  return ghost
}

/** Closest ancestors that scroll vertically, the page itself last. */
function scrollersOf(element: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = []
  for (let parent = element.parentElement; parent; parent = parent.parentElement)
    if (
      parent !== document.body &&
      parent !== document.documentElement &&
      parent.scrollHeight > parent.clientHeight &&
      /auto|scroll/.test(getComputedStyle(parent).overflowY)
    )
      found.push(parent)
  return [...found, document.documentElement]
}

/** Drag and drop of the items of a list, by pointer; `shift` does the same for the keyboard and the menus. */
export function useSortable({ list, count, wraps, move }: SortableOptions): Sortable {
  const { announce } = useAnnouncer()
  let drag: Drag | null = null

  /** Items of the list, in order. */
  const items = (): HTMLElement[] =>
    [...(list.value?.children ?? [])].filter(
      (child): child is HTMLElement => child instanceof HTMLElement && child.hasAttribute(ITEM),
    )

  /** Moves an item and says where it is now. */
  function place(from: number, to: number): void {
    move(from, to)
    announce(`Déplacé en position ${to + 1} sur ${count()}`)
  }

  /** Moves an item, then puts the focus back on its handle: the browser drops it when the element moves. */
  async function shift(index: number, to: number): Promise<void> {
    if (to < 0 || to >= count() || to === index) return
    place(index, to)
    await nextTick()
    const item = items()[to]
    const handle = item?.querySelector<HTMLElement>('[data-sort-grip] button')
    ;(handle ?? item?.querySelector<HTMLElement>('button') ?? item)?.focus()
  }

  /** Starts following a pointer pressed on an item. */
  function press(event: PointerEvent, index: number): void {
    const item = items()[index]
    if (event.button !== 0 || !item || drag) return
    drag = {
      pointer: event.pointerId,
      index,
      item,
      x: event.clientX,
      y: event.clientY,
      lastY: event.clientY,
      shown: null,
      slot: null,
    }
    globalThis.addEventListener('pointermove', onMove, { passive: false })
    globalThis.addEventListener('pointerup', onUp)
    globalThis.addEventListener('pointercancel', onCancel)
    globalThis.addEventListener('keydown', onKeydown, true)
  }

  /** Draws the ghost and the bar, and dims the item left in the list. */
  function show(current: Drag): NonNullable<Drag['shown']> {
    const box = current.item.getBoundingClientRect()
    const ghost = ghostOf(current.item, box.width)
    const bar = document.createElement('div')
    bar.className = 'sort-bar'
    bar.hidden = true
    document.body.append(ghost, bar)
    current.item.classList.add('sort-dragged')
    list.value?.classList.add('sort-zone')
    return { ghost, bar, dx: current.x - box.left, dy: Math.min(current.y - box.top, 150) }
  }

  /** Finds the place under the pointer and shows it. */
  function aim(current: Drag, x: number, y: number): void {
    const bar = current.shown!.bar
    const zone = list.value!.getBoundingClientRect()
    const far = Math.hypot(
      Math.max(zone.left - x, 0, x - zone.right),
      Math.max(zone.top - y, 0, y - zone.bottom),
    )
    current.slot = null
    bar.hidden = far > REACH
    if (bar.hidden) return
    const boxes = items().map((item) => item.getBoundingClientRect())
    // A list laid out in columns reads down one column, then down the next.
    const columns = !wraps() && boxes.some((box) => box.left > boxes[0]!.left)
    const next = boxes.findIndex((box) => {
      if (wraps()) return y < box.top || (y < box.bottom && x < box.left + box.width / 2)
      const above = y < box.top + box.height / 2
      return columns ? x < box.left || (x < box.right && above) : above
    })
    current.slot = next === -1 ? boxes.length : next
    const box = boxes[current.slot] ?? boxes.at(-1)!
    const after = next === -1
    Object.assign(
      bar.style,
      wraps()
        ? {
            left: `${after ? box.right + 2 : box.left - BAR - 1}px`,
            top: `${box.top}px`,
            width: `${BAR}px`,
            height: `${box.height}px`,
          }
        : {
            left: `${box.left}px`,
            top: `${after ? box.bottom + 3 : box.top - BAR - 2}px`,
            width: `${box.width}px`,
            height: `${BAR}px`,
          },
    )
  }

  /** Scrolls what contains the list when the pointer heads for its top or bottom edge. */
  function scroll(current: Drag, y: number): void {
    for (const scroller of scrollersOf(current.item)) {
      const page = scroller === document.documentElement
      const box = scroller.getBoundingClientRect()
      const top = page ? 0 : box.top
      const bottom = page ? globalThis.innerHeight : box.bottom
      if (y < top + EDGE && y <= current.lastY) scroller.scrollTop -= SCROLL_STEP
      else if (y > bottom - EDGE && y >= current.lastY) scroller.scrollTop += SCROLL_STEP
    }
  }

  /** Follows the pointer. */
  function onMove(event: PointerEvent): void {
    if (event.pointerId !== drag?.pointer) return
    const { clientX: x, clientY: y } = event
    if (!drag.shown && Math.hypot(x - drag.x, y - drag.y) < THRESHOLD) return
    event.preventDefault()
    drag.shown ??= show(drag)
    getSelection()?.removeAllRanges()
    drag.shown.ghost.style.translate = `${x - drag.shown.dx}px ${y - drag.shown.dy}px`
    aim(drag, x, y)
    scroll(drag, y)
    drag.lastY = y
  }

  /** Drops the item where the bar was. */
  function onUp(event: PointerEvent): void {
    if (event.pointerId !== drag?.pointer) return
    const done = end()
    if (done?.slot == null) return
    // The item leaves its place first: the ones after it come back by one.
    const to = done.slot > done.index ? done.slot - 1 : done.slot
    if (to !== done.index) place(done.index, to)
  }

  /** Gives the drag up when the system takes its pointer over. */
  function onCancel(event: PointerEvent): void {
    if (event.pointerId === drag?.pointer) cancel()
  }

  /** Gives the drag up, leaving the list as it was. */
  function cancel(): void {
    end()
  }

  /** Escape gives the drag up, before anything else hears it. */
  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !drag?.shown) return
    event.preventDefault()
    event.stopPropagation()
    cancel()
  }

  /** Erases the drag and returns it when something was really dragged. */
  function end(): Drag | null {
    const done = drag
    drag = null
    globalThis.removeEventListener('pointermove', onMove)
    globalThis.removeEventListener('pointerup', onUp)
    globalThis.removeEventListener('pointercancel', onCancel)
    globalThis.removeEventListener('keydown', onKeydown, true)
    if (!done?.shown) return null
    done.shown.ghost.remove()
    done.shown.bar.remove()
    done.item.classList.remove('sort-dragged')
    list.value?.classList.remove('sort-zone')
    // The browser follows the drop with a click, which would open the menu of the handle.
    globalThis.addEventListener('click', swallow, true)
    setTimeout(() => globalThis.removeEventListener('click', swallow, true), 60)
    return done
  }

  onBeforeUnmount(cancel)
  return { count: computed(count), press, shift }
}

/** Stops a click before any button hears it. */
function swallow(event: Event): void {
  event.preventDefault()
  event.stopPropagation()
}
