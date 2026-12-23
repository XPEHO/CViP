<script setup lang="ts">
/** CV as the client reads it, at its full height: scaled to the width it is given, with the ends of its pages and, in the editor, its sections to click. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mergeZones, pageEnds, sectionOfBlock } from '@/services/cv-sheet'
import type { Zone } from '@/services/cv-sheet'
import { sectionInText } from '@/services/version-draft'
import type { EditorSection } from '@/services/version-draft'
import { embedded } from '@/utils/preview-html'
import { scrollToElement } from '@/utils/scroll'

const props = defineProps<{
  /** HTML page of the CV; nothing is shown while it is `null`. */
  html: string | null
  /** Accessible title of the frame. */
  title: string
  /** Whether a click on a section picks it. */
  clickable?: boolean
  /** Whether each experience can also be clicked on its own. */
  byExperience?: boolean
  /** Section shown as picked. */
  selected?: EditorSection | null
}>()
const emit = defineEmits<{
  pick: [section: EditorSection]
  /** Rank of the experience clicked among those of the sheet. */
  experience: [rank: number]
  /** Estimated number of pages, `null` when the sheet is too narrow to tell. */
  pages: [count: number | null]
}>()

/** Width a paper sheet takes on screen, its margins included; under `NARROWEST`, the CV takes its phone layout instead of being scaled. */
const PAPER = 826
const NARROWEST = 480

const box = ref<HTMLElement | null>(null)
const frame = ref<HTMLIFrameElement | null>(null)
/** Page the frame opens on; the next ones replace its body, without the flash of a reload. */
const opened = ref(props.html)
const source = computed(() => (opened.value ? embedded(opened.value) : undefined))
const available = ref(0)
const height = ref(0)
const zones = ref<Zone[]>([])
const ends = ref<number[]>([])
/** Places of the experience cards, when they are clickable on their own. */
const cards = ref<Omit<Zone, 'section'>[]>([])
/** Left edge and width of the sheet, for the marks of the pages. */
const sheetBox = ref({ left: 0, width: 0 })

/** Whether the CV takes its phone layout, whose length says nothing of the printed pages. */
const narrow = computed(() => available.value < NARROWEST)
const width = computed(() => (narrow.value ? available.value : Math.max(PAPER, available.value)))
const scale = computed(() => (width.value ? available.value / width.value : 1))

/** Place of an element of the sheet. */
function boxOf(element: Element) {
  const { top, left, width: across, height: down } = element.getBoundingClientRect()
  return { top, left, width: across, height: down }
}

/** Style that lays a zone over its place. */
function placeOf({ top, left, width: across, height: down }: ReturnType<typeof boxOf>) {
  return { top: `${top}px`, left: `${left}px`, width: `${across}px`, height: `${down}px` }
}

/** Reads the size of the CV and the place of its blocks. */
function measure(): void {
  const page = frame.value?.contentDocument
  const sheet = page?.querySelector('.cv-sheet')
  if (!page || !sheet) return
  height.value = Math.ceil(page.documentElement.getBoundingClientRect().height)
  const paper = sheet.getBoundingClientRect()
  sheetBox.value = { left: paper.left, width: paper.width }
  zones.value = mergeZones(
    [...sheet.querySelectorAll<HTMLElement>(':scope > *')].flatMap((block) => {
      const section = sectionOfBlock(block)
      return section ? [{ section, ...boxOf(block) }] : []
    }),
  )
  cards.value = props.byExperience
    ? [...sheet.querySelectorAll<HTMLElement>('.cv-exp')].map(boxOf)
    : []
  ends.value = narrow.value ? [] : pageEnds(paper.height).map((end) => paper.top + end)
  emit('pages', narrow.value ? null : ends.value.length + 1)
}

/** Shows the current CV in the frame already open. */
function draw(html: string): void {
  const page = frame.value?.contentDocument
  if (!page?.querySelector('.cv-sheet')) {
    opened.value = html
    return
  }
  page.body.replaceWith(new DOMParser().parseFromString(html, 'text/html').body)
  measure()
}

/** Resizes with the page around the frame, and with the CV once its font is there. */
const observer = new ResizeObserver(() => {
  available.value = box.value?.clientWidth ?? 0
  void nextTick(measure)
})

/** Follows the CV once the frame has opened it, up to date with what changed meanwhile. */
function onLoad(): void {
  const page = frame.value?.contentDocument
  if (!page) return
  if (props.html && props.html !== opened.value) draw(props.html)
  observer.observe(page.documentElement)
  measure()
}

watch(
  () => props.html,
  (html) => {
    if (html) draw(html)
  },
)
onMounted(() => {
  if (box.value) observer.observe(box.value)
})
onBeforeUnmount(() => observer.disconnect())

/** Scrolls what surrounds the CV to one of its sections. */
function scrollTo(section: EditorSection): void {
  scrollToElement(box.value?.querySelector(`[data-zone="${section}"]`), 'nearest')
}
defineExpose({ scrollTo })
</script>

<template>
  <div ref="box" class="sheet" :style="{ height: `${height * scale}px` }">
    <div
      v-if="opened"
      class="sheet__paper"
      :style="{ width: `${width}px`, height: `${height}px`, transform: `scale(${scale})` }"
    >
      <!-- Sandboxed without scripts: the CV cannot act on the application, which only measures it. -->
      <iframe
        ref="frame"
        class="sheet__frame"
        :title="title"
        :srcdoc="source"
        sandbox="allow-same-origin"
        @load="onLoad"
      />
      <p
        v-for="(end, i) in ends"
        :key="end"
        class="sheet__end"
        aria-hidden="true"
        :style="{ top: `${end}px`, left: `${sheetBox.left}px`, width: `${sheetBox.width}px` }"
      >
        <span>Page {{ i + 2 }}</span>
      </p>
      <!-- A shortcut of the pointer: the keyboard and the screen readers open a section from the panel. -->
      <div
        v-for="zone in zones"
        :key="zone.section"
        :data-zone="zone.section"
        :class="[
          'sheet__zone',
          {
            'sheet__zone--clickable': clickable,
            'sheet__zone--selected': zone.section === selected,
          },
        ]"
        :title="clickable ? `Modifier : ${sectionInText(zone.section)}` : undefined"
        aria-hidden="true"
        :style="placeOf(zone)"
        @click="clickable && emit('pick', zone.section)"
      />
      <!-- Over the zone of their section, which they narrow down to one experience. -->
      <div
        v-for="(card, rank) in cards"
        :key="rank"
        class="sheet__zone sheet__zone--clickable"
        :data-experience="rank"
        title="Modifier cette expérience"
        aria-hidden="true"
        :style="placeOf(card)"
        @click="emit('experience', rank)"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.sheet {
  position: relative;
  width: 100%;
  overflow: hidden;

  &__paper {
    position: absolute;
    inset: 0 auto auto 0;
    transform-origin: 0 0;
  }

  &__frame {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    // The document inside is light: a dark scheme would give the frame an opaque canvas.
    color-scheme: light;
  }

  &__end {
    position: absolute;
    display: flex;
    justify-content: flex-end;
    margin: 0;
    border-top: 1px dashed var(--color-border-input);
    pointer-events: none;

    span {
      padding: 0.125rem 0.5rem;
      background: var(--color-surface);
      color: var(--color-muted);
      font-size: 0.75rem;
      font-weight: 700;
    }
  }

  &__zone {
    position: absolute;
    border-radius: 0.375rem;
    outline: 2px solid transparent;
    outline-offset: 0.375rem;
    pointer-events: none;

    &--clickable {
      cursor: pointer;
      pointer-events: auto;

      &:hover {
        outline-color: var(--color-primary-line);
      }
    }

    &--selected {
      outline-color: var(--color-primary);
    }

    &--selected:hover {
      outline-color: var(--color-primary);
    }
  }
}
</style>
