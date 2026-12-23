import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import type { Editor } from '@tiptap/vue-3'
import RichTextField from './RichTextField.vue'

enableAutoUnmount(afterEach)

/** Field attached to the page, holding this text. */
async function mountField(modelValue = '') {
  const wrapper = mount(RichTextField, {
    attachTo: document.body,
    props: { id: 'synthese', label: 'Synthèse', hint: 'Trois phrases.', modelValue },
  })
  // The library attaches its text area one tick after the component.
  await flushPromises()
  const area = wrapper.get<HTMLElement & { editor: Editor }>('#synthese')
  return { wrapper, area, editor: area.element.editor }
}

/** Last value sent by the field. */
const sent = (wrapper: Awaited<ReturnType<typeof mountField>>['wrapper']) =>
  wrapper.emitted('update:modelValue')?.at(-1)?.[0]

describe('RichTextField', () => {
  it('montre un texte enregistré avec sa mise en forme, sans rien envoyer', async () => {
    const { wrapper, area } = await mountField('Du **gras**\n\n- un\n- deux')
    expect(area.element.querySelector('strong')?.textContent).toBe('gras')
    expect(area.findAll('li')).toHaveLength(2)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('est une zone de texte étiquetée, avec son aide', async () => {
    const { wrapper, area } = await mountField()
    expect(area.attributes()).toMatchObject({ role: 'textbox', 'aria-multiline': 'true' })
    expect(wrapper.get(`#${area.attributes('aria-labelledby')}`).text()).toBe('Synthèse')
    expect(wrapper.get(`#${area.attributes('aria-describedby')}`).text()).toBe('Trois phrases.')
  })

  it('met en gras, en italique ou en liste, et le montre sur ses boutons', async () => {
    const { wrapper, editor } = await mountField('mot')
    editor.commands.selectAll()

    await wrapper.get('button[aria-label=Gras]').trigger('click')
    expect(sent(wrapper)).toBe('**mot**')
    expect(wrapper.get('button[aria-label=Gras]').attributes('aria-pressed')).toBe('true')

    await wrapper.get('button[aria-label=Italique]').trigger('click')
    expect(sent(wrapper)).toBe('*mot*')

    await wrapper.get('button[aria-label=Italique]').trigger('click')
    await wrapper.get('button[aria-label="Liste à puces"]').trigger('click')
    expect(sent(wrapper)).toBe('- mot')
  })

  it('n’annule que ce qui a été tapé dans le champ, jamais un texte remplacé ailleurs', async () => {
    const { wrapper, area, editor } = await mountField('Texte de A')
    editor.commands.insertContentAt(1, 'Tapé. ')
    await wrapper.setProps({ modelValue: 'Texte de B' })

    editor.commands.undo()
    expect(area.text()).toBe('Texte de B')

    editor.commands.insertContentAt(1, 'Tapé. ')
    expect(sent(wrapper)).toBe('Tapé. Texte de B')
    editor.commands.undo()
    expect(sent(wrapper)).toBe('Texte de B')
  })

  it('suit une valeur changée ailleurs', async () => {
    const { wrapper, area } = await mountField('avant')
    await wrapper.setProps({ modelValue: 'après *annulation*' })
    expect(area.text()).toBe('après annulation')
    expect(area.find('em').exists()).toBe(true)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('se parcourt aux flèches, un seul bouton restant dans l’ordre de tabulation', async () => {
    const { wrapper } = await mountField()
    const buttons = wrapper.findAll<HTMLButtonElement>('[role=toolbar] button')
    const tabs = () => buttons.map((button) => button.attributes('tabindex'))
    expect(tabs()).toEqual(['0', '-1', '-1'])

    buttons[0]!.element.focus()
    await buttons[0]!.trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(buttons[2]!.element)
    expect(tabs()).toEqual(['-1', '-1', '0'])
    await buttons[2]!.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(buttons[0]!.element)
  })

  it('nettoie un collage : les puces deviennent une liste, le reste du texte simple', async () => {
    const { wrapper, editor } = await mountField()
    // jsdom has no clipboard event of its own.
    vi.stubGlobal('ClipboardEvent', Event)
    editor.view.pasteHTML(
      '<h2 style="color:red">Titre</h2><p>·\u00a0\u00a0un</p><p>• <b>deux</b></p><p><a href="https://example.org">Fin</a></p>',
    )
    expect(sent(wrapper)).toBe('Titre\n\n- un\n- **deux**\n\nFin')

    editor.commands.clearContent()
    editor.view.pasteText('Missions\n• un\n• deux')
    expect(sent(wrapper)).toBe('Missions\n\n- un\n- deux')
  })
})
