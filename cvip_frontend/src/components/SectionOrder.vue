<script setup lang="ts">
/** Sections of a version, in the order of the CV: each one shown or hidden, moved up or down as the template allows. */
import { computed } from 'vue'
import { SECTION_LABELS } from '@/api/cv/cv.api'
import type { CvSectionId, DiffSection, DiffSectionId } from '@/api/cv/cv.api'
import DiffGroups from '@/components/DiffGroups.vue'
import SortableList from '@/components/SortableList.vue'
import SortGrip from '@/components/SortGrip.vue'
import { moveItem, toggleItem } from '@/services/list'

const props = withDefaults(defineProps<{ gaps?: DiffSection[] }>(), { gaps: () => [] })

/** Sections of the differences that fall under a section of the CV; the identity falls under the profile, and the ones the editor itself shows as fields have none here. */
const GAP_SECTIONS: Record<CvSectionId, DiffSectionId[]> = {
  summary: ['identity'],
  experience: [],
  skills: [],
  aiExpertise: [],
  languages: ['languages'],
  education: ['education'],
  certifications: ['certifications'],
  sectors: ['sectors'],
  interests: ['interests'],
}

/** Differences to draw under the row of these sections. */
const gapsOf = (ids: CvSectionId[]): DiffSection[] => {
  const wanted = new Set(ids.flatMap((id) => GAP_SECTIONS[id]))
  return props.gaps.filter(({ section }) => wanted.has(section))
}

/** Order of the sections in the layout. */
const order = defineModel<CvSectionId[]>('order', { required: true })
/** Hidden sections of the layout. */
const hidden = defineModel<CvSectionId[]>('hidden', { required: true })

/** Sections the CV draws as one block (two cards side by side): they move together. */
const TRAINING_SECTIONS: readonly CvSectionId[] = ['education', 'certifications', 'languages']

/** Row of the list: one section, or the training sections moved as one block. */
type SectionRow =
  | { kind: 'section'; id: CvSectionId; label: string }
  | { kind: 'training'; ids: CvSectionId[]; label: string }

/** Rows that can be moved, in the order of the CV; the summary always opens the CV, so it has none. */
const rows = computed<SectionRow[]>(() => {
  const result: SectionRow[] = []
  for (const id of order.value) {
    if (id === 'summary') continue
    if (!TRAINING_SECTIONS.includes(id)) {
      result.push({ kind: 'section', id, label: SECTION_LABELS[id] })
    } else if (!result.some((row) => row.kind === 'training')) {
      result.push({
        kind: 'training',
        ids: TRAINING_SECTIONS.filter((section) => order.value.includes(section)),
        label: 'Formations, certifications & langues',
      })
    }
  }
  return result
})

/** Whether a section is shown. */
function isShown(id: CvSectionId): boolean {
  return !hidden.value.includes(id)
}

/** Shows or hides a section. */
function toggle(id: CvSectionId): void {
  hidden.value = toggleItem(hidden.value, id)
}

/** Moves a row to another place, the summary staying first. */
function move(from: number, to: number): void {
  order.value = [
    'summary',
    ...moveItem(rows.value, from, to - from).flatMap((row) =>
      row.kind === 'section' ? [row.id] : row.ids,
    ),
  ]
}
</script>

<template>
  <p class="hint">
    Le profil ouvre toujours le CV ; formations, certifications et langues forment un seul bloc.
  </p>
  <div class="check check--boxed">
    <input
      id="section-summary"
      type="checkbox"
      :checked="isShown('summary')"
      @change="toggle('summary')"
    />
    <label for="section-summary" class="sections__name">{{ SECTION_LABELS.summary }}</label>
    <span class="badge" :class="{ 'badge--success': isShown('summary') }">
      {{ isShown('summary') ? 'Affichée' : 'Masquée' }}
    </span>
    <DiffGroups v-if="gapsOf(['summary']).length" :gaps="gapsOf(['summary'])" labelled />
  </div>
  <SortableList
    v-slot="{ item: row, index: i }"
    class="sections"
    tag="ol"
    :items="rows"
    :item-key="(row) => row.label"
    @move="move"
  >
    <div class="check check--boxed">
      <SortGrip :label="row.label" :index="i" />
      <template v-if="row.kind === 'section'">
        <input
          :id="`section-${row.id}`"
          type="checkbox"
          :checked="isShown(row.id)"
          @change="toggle(row.id)"
        />
        <label :for="`section-${row.id}`" class="sections__name">{{ row.label }}</label>
        <span class="badge" :class="{ 'badge--success': isShown(row.id) }">
          {{ isShown(row.id) ? 'Affichée' : 'Masquée' }}
        </span>
      </template>
      <template v-else>
        <span :id="`sections-${i}`" class="sections__name">{{ row.label }}</span>
        <fieldset :aria-labelledby="`sections-${i}`" class="sections__parts">
          <span v-for="id in row.ids" :key="id" class="sections__part">
            <input
              :id="`section-${id}`"
              type="checkbox"
              :checked="isShown(id)"
              @change="toggle(id)"
            />
            <label :for="`section-${id}`">{{ SECTION_LABELS[id] }}</label>
          </span>
        </fieldset>
      </template>
      <DiffGroups
        v-if="gapsOf(row.kind === 'section' ? [row.id] : row.ids).length"
        :gaps="gapsOf(row.kind === 'section' ? [row.id] : row.ids)"
        :labelled="row.kind === 'training'"
      />
    </div>
  </SortableList>
</template>

<style scoped lang="scss">
// The training sections: one checkbox each, pushed to the right like the badge of the other rows.
.sections__parts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  // A fieldset brings its own border and spacing, and refuses to shrink below its content.
  min-width: 0;
  margin: 0 0 0 auto;
  padding: 0;
  border: 0;
  font-weight: 400;
}

.sections__part {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}
</style>
