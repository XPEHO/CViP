<script setup lang="ts">
/** Experiences of a version, in the two blocks of the CV: each one shown, hidden, moved, or given a text of its own. */
import { computed } from 'vue'
import type { ExperienceKind } from '@/api/cv/cv.api'
import SortableList from '@/components/SortableList.vue'
import VersionExperience from '@/components/VersionExperience.vue'
import {
  experienceKeys,
  experiencesOf,
  withExperience,
  withMovedExperience,
} from '@/services/version-draft'
import { experienceLabel } from '@/services/career'
import type { PlacedExperience, VersionDraft } from '@/services/version-draft'

const props = defineProps<{ draft: VersionDraft }>()
const emit = defineEmits<{
  /** The draft changed; `message` says what, when the change may be undone from it, and `field` where, when typing. */
  change: [draft: VersionDraft, message?: string, field?: string]
}>()

/** Titles of the two blocks, as on the CV. */
const BLOCKS: { kind: ExperienceKind; title: string }[] = [
  { kind: 'mission', title: 'Parcours professionnel' },
  { kind: 'previous', title: 'Expériences antérieures' },
]

const keys = computed(() => experienceKeys(props.draft.content.experiences))
/** Blocks that hold something, with their experiences. */
const blocks = computed(() =>
  BLOCKS.map((block) => ({
    ...block,
    placed: experiencesOf(props.draft.content.experiences, block.kind),
  })).filter(({ placed }) => placed.length > 0),
)

/** Key of an experience. */
const keyOf = ({ index }: PlacedExperience): string => keys.value[index]!

/** Id of the text field of an experience; an id takes no space. */
const fieldId = (placed: PlacedExperience): string =>
  `experience-${encodeURIComponent(keyOf(placed))}`

/** Hides or shows an experience. */
function toggle({ experience, index }: PlacedExperience): void {
  const hidden = !experience.hidden
  emit(
    'change',
    withExperience(props.draft, index, { hidden }),
    hidden ? `${experienceLabel(experience)} : expérience masquée` : undefined,
  )
}
</script>

<template>
  <p v-if="blocks.length === 0" class="hint">Le CV maître n’a aucune expérience.</p>
  <section v-for="{ kind, title, placed } in blocks" :key="kind" class="block">
    <h3>{{ title }}</h3>
    <SortableList
      class="block__list"
      :items="placed"
      :item-key="keyOf"
      @move="(from, to) => emit('change', withMovedExperience(draft, kind, from, to))"
    >
      <template #default="{ item, index }">
        <VersionExperience
          :experience="item.experience"
          :index="index"
          :field-id="fieldId(item)"
          @toggle="toggle(item)"
          @rewrite="
            emit(
              'change',
              withExperience(draft, item.index, { description: $event }),
              undefined,
              keyOf(item),
            )
          "
        />
      </template>
    </SortableList>
  </section>
</template>

<style scoped lang="scss">
.block {
  h3 {
    margin: 0 0 0.75rem;
    font-size: 0.9375rem;
  }

  &__list {
    display: grid;
    gap: 0.5625rem;
  }
}
</style>
