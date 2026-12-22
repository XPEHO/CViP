import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useToast } from '@/composables/useToast'
import ToastMessage from './ToastMessage.vue'

enableAutoUnmount(afterEach)
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  useToast().dismiss()
  vi.useRealTimers()
})

describe('ToastMessage', () => {
  it('affiche le message quelques secondes dans une zone annoncée', async () => {
    const wrapper = mount(ToastMessage)
    expect(wrapper.get('[aria-live=polite]').text()).toBe('')

    useToast().show('Expérience déplacée')
    await nextTick()
    expect(wrapper.get('[aria-live=polite]').text()).toBe('Expérience déplacée')
    expect(wrapper.find('button').exists()).toBe(false)

    vi.advanceTimersByTime(6500)
    await nextTick()
    expect(wrapper.get('[aria-live=polite]').text()).toBe('')
  })

  it('annule l’action une seule fois', async () => {
    const undo = vi.fn<() => void>()
    const wrapper = mount(ToastMessage)
    useToast().show('Compétence retirée', undo)
    await nextTick()

    await wrapper.get('button').trigger('click')
    expect(undo).toHaveBeenCalledOnce()
    expect(wrapper.get('[aria-live=polite]').text()).toBe('')
  })

  it('reste affiché tant qu’on le survole ou qu’on y a le focus', async () => {
    const wrapper = mount(ToastMessage)
    useToast().show('Compétence retirée', () => {})
    await nextTick()

    await wrapper.get('[aria-live=polite]').trigger('focusin')
    vi.advanceTimersByTime(20_000)
    await nextTick()
    expect(wrapper.text()).toContain('Compétence retirée')

    await wrapper.get('[aria-live=polite]').trigger('focusout')
    vi.advanceTimersByTime(6500)
    await nextTick()
    expect(wrapper.text()).toBe('')
  })

  it('un message remplace le précédent et repart pour toute la durée', async () => {
    const wrapper = mount(ToastMessage)
    useToast().show('Premier')
    await nextTick()
    vi.advanceTimersByTime(6000)
    useToast().show('Second')
    await nextTick()
    vi.advanceTimersByTime(6000)
    await nextTick()
    expect(wrapper.text()).toBe('Second')
  })
})
