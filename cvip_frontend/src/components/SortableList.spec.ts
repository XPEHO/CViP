import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import type { Component } from 'vue'
import { useAnnouncer } from '@/composables/useAnnouncer'
import { moveItem } from '@/services/list'
import SortableList from './SortableList.vue'
import SortGrip from './SortGrip.vue'

enableAutoUnmount(afterEach)

/** List of three rows, 40 px high each, whose parent applies the moves. */
function mountList({ whole = false, locked = false } = {}) {
  const items = ref(['A', 'B', 'C'])
  const Host = defineComponent({
    components: { SortableList: SortableList as Component, SortGrip },
    setup: () => ({
      items,
      whole,
      locked,
      onMove: (from: number, to: number) => {
        items.value = moveItem(items.value, from, to - from)
      },
    }),
    template: `
      <SortableList :items="items" :item-key="(item) => item" :whole="whole" :locked="locked" @move="onMove">
        <template #default="{ item, index }">
          <SortGrip v-if="!whole" :label="item" :index="index" />
          <button v-else :id="'puce-' + item">{{ item }}</button>
        </template>
      </SortableList>`,
  })
  const wrapper = mount(Host, { attachTo: document.body })
  return { wrapper, items }
}

/** Sends a pointer event, as jsdom has no layout nor pointer of its own. */
function point(target: EventTarget, type: string, y: number, pointerId = 1, x = 10): void {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: x,
    clientY: y,
  })
  target.dispatchEvent(Object.assign(event, { pointerId }))
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const rows = this.parentElement ? [...this.parentElement.children] : []
    if (this.matches('[data-sort-item]')) return new DOMRect(0, rows.indexOf(this) * 40, 200, 40)
    return new DOMRect(0, 0, 200, 120)
  })
})
afterEach(async () => {
  vi.restoreAllMocks()
  // The click that follows a drop is ignored for a moment: the next test must be able to click.
  await new Promise((resolve) => setTimeout(resolve, 70))
})

describe('SortableList', () => {
  it('ignore un autre doigt pendant le glissement', async () => {
    const { wrapper, items } = mountList()
    point(wrapper.findAll('[data-sort-grip]')[0]!.element, 'pointerdown', 20)
    point(window, 'pointermove', 90)

    point(window, 'pointermove', 10, 2)
    point(window, 'pointerup', 10, 2)
    point(window, 'pointercancel', 10, 2)
    expect(document.querySelector('.sort-ghost')).not.toBeNull()

    point(window, 'pointermove', 119)
    point(window, 'pointerup', 119)
    await nextTick()
    expect(items.value).toEqual(['B', 'C', 'A'])
  })

  it('dépose une ligne là où la barre l’annonce', async () => {
    const { wrapper, items } = mountList()
    const grip = wrapper.findAll('[data-sort-grip]')[0]!.element

    point(grip, 'pointerdown', 20)
    point(window, 'pointermove', 90)
    expect(document.querySelector('.sort-ghost')?.getAttribute('aria-hidden')).toBe('true')
    expect(document.querySelector<HTMLElement>('.sort-bar')?.hidden).toBe(false)
    point(window, 'pointermove', 119)
    point(window, 'pointerup', 119)
    await nextTick()

    expect(items.value).toEqual(['B', 'C', 'A'])
    expect(document.querySelector('.sort-ghost, .sort-bar, .sort-dragged, .sort-zone')).toBeNull()
    expect(useAnnouncer().announcement.value.text).toBe('Déplacé en position 3 sur 3')
  })

  it('en colonnes, dépose sous la dernière ligne de la colonne visée', async () => {
    // « A » and « B » in the left column, « C » at the top of the right one.
    const places = [
      new DOMRect(0, 0, 200, 40),
      new DOMRect(0, 40, 200, 40),
      new DOMRect(220, 0, 200, 40),
    ]
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      const rows = this.parentElement ? [...this.parentElement.children] : []
      if (this.matches('[data-sort-item]')) return places[rows.indexOf(this)]!
      return new DOMRect(0, 0, 420, 80)
    })
    const { wrapper, items } = mountList()
    const grip = wrapper.findAll('[data-sort-grip]')[0]!.element

    point(grip, 'pointerdown', 20)
    point(window, 'pointermove', 35, 1, 300)
    point(window, 'pointerup', 35, 1, 300)
    await nextTick()

    expect(items.value).toEqual(['B', 'C', 'A'])
  })

  it('ne change rien pour un simple clic, un dépôt trop loin ou Échap', () => {
    const { wrapper, items } = mountList()
    const grip = wrapper.findAll('[data-sort-grip]')[0]!.element

    point(grip, 'pointerdown', 20)
    point(window, 'pointermove', 22)
    point(window, 'pointerup', 22)

    point(grip, 'pointerdown', 20)
    point(window, 'pointermove', 400)
    expect(document.querySelector<HTMLElement>('.sort-bar')?.hidden).toBe(true)
    point(window, 'pointerup', 400)

    point(grip, 'pointerdown', 20)
    point(window, 'pointermove', 100)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(document.querySelector('.sort-ghost')).toBeNull()
    point(window, 'pointerup', 100)

    expect(items.value).toEqual(['A', 'B', 'C'])
  })

  it('déplace au clavier en gardant le focus sur la poignée', async () => {
    const { wrapper, items } = mountList()
    await wrapper.get('[aria-label="Déplacer A"]').trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()

    expect(items.value).toEqual(['B', 'A', 'C'])
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Déplacer A')

    await wrapper.get('[aria-label="Déplacer B"]').trigger('keydown', { key: 'ArrowUp' })
    expect(items.value).toEqual(['B', 'A', 'C'])
  })

  it('propose les mêmes déplacements dans le menu de la poignée', async () => {
    const { wrapper, items } = mountList()
    await wrapper.get('[aria-label="Déplacer C"]').trigger('click')
    const entries = wrapper.findAll('[role=menuitem]')
    expect(entries.map((entry) => entry.text())).toEqual([
      'Monter',
      'Descendre',
      'Mettre en premier',
      'Mettre en dernier',
    ])
    expect(entries.map((entry) => entry.attributes('disabled') !== undefined)).toEqual([
      false,
      true,
      false,
      true,
    ])

    await entries[2]!.trigger('click')
    await flushPromises()
    expect(items.value).toEqual(['C', 'A', 'B'])
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Déplacer C')
  })

  it('sans poignée, l’élément entier se déplace, sauf si l’ordre est figé', async () => {
    const free = mountList({ whole: true })
    await free.wrapper.get('#puce-A').trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(free.items.value).toEqual(['B', 'A', 'C'])
    expect(document.activeElement?.id).toBe('puce-A')
    free.wrapper.unmount()

    const { wrapper, items } = mountList({ whole: true, locked: true })
    await wrapper.get('#puce-A').trigger('keydown', { key: 'ArrowRight' })
    point(wrapper.get('#puce-A').element, 'pointerdown', 20)
    point(window, 'pointermove', 100)
    point(window, 'pointerup', 100)
    expect(items.value).toEqual(['A', 'B', 'C'])
  })
})
