import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { addDays } from '@/services/share-duration'
import ShareExtendDialog from './ShareExtendDialog.vue'

/** Mounts the open window on an access ending in this number of days. */
const mountDialog = (days: number) => {
  const expiresAt = addDays(new Date().toISOString(), days).toISOString()
  const wrapper = mount(ShareExtendDialog, {
    props: { open: true, subject: '« AO fictif »', expiresAt },
  })
  return { wrapper, expiresAt }
}

describe('ShareExtendDialog', () => {
  it('montre la nouvelle date et l’envoie, pour une durée au choix', async () => {
    const { wrapper, expiresAt } = mountDialog(10)
    expect(wrapper.get('output').text()).toContain('Nouvel accès ouvert jusqu’au')

    await wrapper.get('input[value=custom]').setValue()
    expect(wrapper.get('output').text()).toBe('')
    await wrapper.get('input[type=number]').setValue(12)
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toEqual([[addDays(expiresAt, 12)]])
  })

  it('refuse un nombre de jours qui dépasse 90 jours ou n’est pas entier', async () => {
    const { wrapper } = mountDialog(80)
    await wrapper.get('input[value=custom]').setValue()

    for (const days of [30, 1.5, 0]) {
      await wrapper.get('input[type=number]').setValue(days)
      await wrapper.get('form').trigger('submit')
    }

    expect(wrapper.emitted('submit')).toBeUndefined()
  })

  it('ferme les durées trop longues et choisit la plus longue possible', () => {
    const { wrapper } = mountDialog(80)

    expect(wrapper.get<HTMLInputElement>('input[value="7"]').element.checked).toBe(true)
    expect(wrapper.get('input[value="15"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('input[value="30"]').attributes('disabled')).toBeDefined()
  })

  it('dit que l’accès est déjà ouvert au plus long', () => {
    const { wrapper } = mountDialog(90)

    expect(wrapper.get('.alert').text()).toContain('déjà ouvert au plus long')
    expect(wrapper.get('button[type=submit]').attributes('disabled')).toBeDefined()
  })
})
