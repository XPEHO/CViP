import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import ActionMenu from './ActionMenu.vue'

enableAutoUnmount(afterEach)

/** Menu of three actions, attached so that the focus is real. */
function mountMenu() {
  const run = {
    rename: vi.fn<() => void>(),
    share: vi.fn<() => void>(),
    remove: vi.fn<() => void>(),
  }
  const wrapper = mount(ActionMenu, {
    attachTo: document.body,
    props: {
      label: 'Actions, AO fictif',
      actions: [
        { label: 'Renommer', run: run.rename },
        { label: 'Partager', disabled: true, run: run.share },
        { label: 'Supprimer', danger: true, run: run.remove },
      ],
    },
  })
  const button = wrapper.get('button[aria-haspopup=menu]')
  return { wrapper, run, button }
}

/** Text of the focused element. */
const focused = () => document.activeElement?.textContent?.trim()

describe('ActionMenu', () => {
  it('a l’apparence d’un bouton icône, sauf demande contraire', () => {
    expect(mountMenu().button.classes()).toEqual(['btn', 'btn--icon'])
  })

  it('s’ouvre sur la première action et le dit', async () => {
    const { wrapper, button } = mountMenu()
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[role=menu]').exists()).toBe(false)

    await button.trigger('click')

    expect(button.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[role=menu]').attributes('aria-label')).toBe('Actions, AO fictif')
    await vi.waitFor(() => expect(focused()).toBe('Renommer'))
  })

  it('se parcourt au clavier en passant les actions désactivées', async () => {
    const { wrapper, button } = mountMenu()
    await button.trigger('click')
    await vi.waitFor(() => expect(focused()).toBe('Renommer'))
    const menu = wrapper.get('[role=menu]')

    await menu.trigger('keydown', { key: 'ArrowDown' })
    expect(focused()).toBe('Supprimer')
    await menu.trigger('keydown', { key: 'ArrowDown' })
    expect(focused()).toBe('Renommer')
    await menu.trigger('keydown', { key: 'ArrowUp' })
    expect(focused()).toBe('Supprimer')
    await menu.trigger('keydown', { key: 'Home' })
    expect(focused()).toBe('Renommer')
    await menu.trigger('keydown', { key: 'End' })
    expect(focused()).toBe('Supprimer')
  })

  it('se ferme au clavier même quand aucune action n’est possible', async () => {
    const { wrapper, button } = mountMenu()
    await wrapper.setProps({ actions: [{ label: 'Monter', disabled: true, run: () => {} }] })
    await button.trigger('click')
    const menu = wrapper.get('[role=menu]')
    await vi.waitFor(() => expect(document.activeElement).toBe(menu.element))

    await menu.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[role=menu]').exists()).toBe(false)
  })

  it('à la souris, seule l’action survolée est mise en évidence', async () => {
    const { wrapper, button } = mountMenu()
    await button.trigger('click', { detail: 1 })
    const menu = wrapper.get('[role=menu]')
    await vi.waitFor(() => expect(document.activeElement).toBe(menu.element))

    const remove = wrapper.findAll('[role=menuitem]')[2]!
    await remove.trigger('pointerenter')
    expect(focused()).toBe('Supprimer')
    await remove.trigger('pointerleave')
    expect(document.activeElement).toBe(menu.element)

    await menu.trigger('keydown', { key: 'ArrowUp' })
    expect(focused()).toBe('Supprimer')
  })

  it('se ferme avec Échap en rendant le focus au bouton', async () => {
    const { wrapper, button } = mountMenu()
    await button.trigger('click')
    await wrapper.get('[role=menu]').trigger('keydown', { key: 'Escape' })

    expect(wrapper.find('[role=menu]').exists()).toBe(false)
    expect(document.activeElement).toBe(button.element)
  })

  it('se ferme au second clic et au clic ailleurs', async () => {
    const { wrapper, button } = mountMenu()
    await button.trigger('click')
    await button.trigger('click')
    expect(wrapper.find('[role=menu]').exists()).toBe(false)

    await button.trigger('click')
    await vi.waitFor(() => expect(focused()).toBe('Renommer'))
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await vi.waitFor(() => expect(wrapper.find('[role=menu]').exists()).toBe(false))
  })

  it('lance l’action choisie une fois le menu fermé', async () => {
    const { wrapper, run, button } = mountMenu()
    await button.trigger('click')
    await wrapper.findAll('[role=menuitem]')[2]!.trigger('click')

    expect(run.remove).toHaveBeenCalledOnce()
    expect(wrapper.find('[role=menu]').exists()).toBe(false)
    expect(document.activeElement).toBe(button.element)
  })
})
