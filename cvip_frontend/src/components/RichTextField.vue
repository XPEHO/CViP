<script setup lang="ts">
/** Field of a CV text shown as it will be read, with buttons for bold, italics and bullet lists; its value stays in limited Markdown. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Extension } from '@tiptap/core'
import { Bold } from '@tiptap/extension-bold'
import { Document } from '@tiptap/extension-document'
import { HardBreak } from '@tiptap/extension-hard-break'
import { Italic } from '@tiptap/extension-italic'
import { BulletList, ListItem, ListKeymap } from '@tiptap/extension-list'
import { Paragraph } from '@tiptap/extension-paragraph'
import { Text } from '@tiptap/extension-text'
import { Placeholder, UndoRedo } from '@tiptap/extensions'
import { Plugin } from '@tiptap/pm/state'
import { Editor, EditorContent } from '@tiptap/vue-3'
import { Bold as BoldIcon, Italic as ItalicIcon, List as ListIcon } from '@lucide/vue'
import { toMarkdown, toRichText } from '@/services/rich-text'
import { listPastedBullets, parsePastedText } from '@/utils/pasted-text'

const props = withDefaults(
  defineProps<{
    /** Id of the text area. */
    id: string
    label: string
    hint?: string
    /** Example shown while the field is empty. */
    placeholder?: string
    /** Height of the empty field, in lines. */
    rows?: number
  }>(),
  { hint: undefined, placeholder: '', rows: 4 },
)
const text = defineModel<string>({ required: true })

const labelId = computed(() => `${props.id}-label`)
const hintId = computed(() => `${props.id}-hint`)

/** Value the editor holds, to tell a change made outside from its own. */
// eslint-disable-next-line vue/no-ref-object-reactivity-loss -- a snapshot on purpose, compared below with each new value
let current = text.value

/** Turns the bullets of a pasted text into a list. */
const PastedBullets = Extension.create({
  name: 'pastedBullets',
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        clipboardTextParser: (pasted, context) => parsePastedText(pasted, context.doc.type.schema),
        transformPasted: listPastedBullets,
      },
    }),
  ],
})

const editor = new Editor({
  content: toRichText(current),
  // Its style is a `<style>` element added to the page; the few rules needed are below.
  injectCSS: false,
  extensions: [
    Document,
    Paragraph,
    Text,
    HardBreak,
    // The saved format cannot hold a text both bold and in italics.
    Bold.extend({ excludes: '_' }),
    Italic.extend({ excludes: '_' }),
    BulletList,
    // One line per item, as on the CV: neither paragraphs nor lists inside.
    ListItem.extend({ content: 'paragraph' }),
    ListKeymap,
    UndoRedo,
    PastedBullets,
    ...(props.placeholder ? [Placeholder.configure({ placeholder: props.placeholder })] : []),
  ],
  editorProps: {
    attributes: () => ({
      id: props.id,
      class: 'rich__text',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-labelledby': labelId.value,
      ...(props.hint ? { 'aria-describedby': hintId.value } : {}),
      ...(props.placeholder ? { 'aria-placeholder': props.placeholder } : {}),
    }),
  },
  onUpdate: ({ editor: changed }) => {
    current = toMarkdown(changed.getJSON())
    text.value = current
  },
  onTransaction: ({ editor: changed }) => {
    active.value = FORMATS.map(({ name }) => changed.isActive(name))
  },
})
onBeforeUnmount(() => editor.destroy())

defineExpose({
  /** Puts the cursor in the field, without moving the page. */
  focus: () => editor.commands.focus(null, { scrollIntoView: false }),
})

watch(text, (value) => {
  if (value === current) return
  current = value
  editor
    .chain()
    // Undoing in the field only takes back what was typed there, never another text put in its place.
    .setMeta('addToHistory', false)
    .setContent(toRichText(value), { emitUpdate: false })
    .run()
})

/** Formats of the toolbar, each with its shortcut. */
const FORMATS = [
  {
    name: 'bold',
    label: 'Gras',
    title: 'Gras (Ctrl+B)',
    icon: BoldIcon,
    run: () => editor.chain().focus().toggleBold().run(),
  },
  {
    name: 'italic',
    label: 'Italique',
    title: 'Italique (Ctrl+I)',
    icon: ItalicIcon,
    run: () => editor.chain().focus().toggleItalic().run(),
  },
  {
    name: 'bulletList',
    label: 'Liste à puces',
    title: 'Liste à puces',
    icon: ListIcon,
    run: () => editor.chain().focus().toggleBulletList().run(),
  },
]
/** Whether each format applies where the cursor is. */
const active = ref(FORMATS.map(() => false))

const toolbar = ref<HTMLElement | null>(null)
/** Button of the toolbar that the Tab key reaches; the arrows go to the others. */
const reachable = ref(0)

/** Goes from a button of the toolbar to another with the arrows, Home and End. */
function onToolbarKey(event: KeyboardEvent): void {
  const last = FORMATS.length - 1
  const at = reachable.value
  const target = {
    ArrowRight: at === last ? 0 : at + 1,
    ArrowLeft: at === 0 ? last : at - 1,
    Home: 0,
    End: last,
  }[event.key]
  if (target === undefined) return
  event.preventDefault()
  reachable.value = target
  toolbar.value?.querySelectorAll('button')[target]?.focus()
}
</script>

<template>
  <div class="field rich">
    <div class="rich__head">
      <!-- Not a `label`: it cannot name an editable area, which it only gives the focus to. -->
      <span :id="labelId" class="rich__label" @click="editor.commands.focus()">{{ label }}</span>
      <div
        ref="toolbar"
        class="rich__toolbar"
        role="toolbar"
        :aria-label="`Mise en forme, ${label}`"
        :aria-controls="id"
        @keydown="onToolbarKey"
      >
        <!-- The press must not take the selection away from the text. -->
        <button
          v-for="(format, i) in FORMATS"
          :key="format.name"
          type="button"
          class="btn btn--icon rich__format"
          :aria-label="format.label"
          :title="format.title"
          :aria-pressed="active[i]"
          :tabindex="i === reachable ? 0 : -1"
          @mousedown.prevent
          @focus="reachable = i"
          @click="format.run"
        >
          <component :is="format.icon" aria-hidden="true" :size="16" />
        </button>
      </div>
    </div>
    <EditorContent :editor="editor" class="rich__frame" :style="{ '--rows': rows }" />
    <span v-if="hint" :id="hintId" class="hint">{{ hint }}</span>
  </div>
</template>

<style scoped lang="scss">
.rich {
  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  &__label {
    color: var(--color-text);
    font-size: 0.875rem;
    font-weight: 700;
  }

  &__toolbar {
    display: flex;
    gap: 0.125rem;
  }

  &__format {
    width: 2rem;
    min-height: 2rem;

    &[aria-pressed='true'] {
      border-color: var(--color-primary-line);
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
    }
  }

  // The text area belongs to the editor library.
  :deep(.rich__text) {
    min-height: calc(var(--rows) * 1.5rem + 1.25rem);
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--color-border-input);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: break-spaces;

    p,
    ul {
      margin: 0 0 0.5rem;
    }

    > :last-child {
      margin-bottom: 0;
    }

    ul {
      padding-left: 1.25rem;
      list-style: disc;
    }

    li p {
      margin: 0;
    }

    p.is-editor-empty:first-child::before {
      float: left;
      height: 0;
      color: var(--color-muted);
      content: attr(data-placeholder);
      pointer-events: none;
    }
  }
}
</style>
