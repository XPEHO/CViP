<script setup lang="ts">
/** Skills of a version by category: each one shown, hidden or moved, and the categories put at the top of the CV. */
import { computed, nextTick, ref } from 'vue'
import type { CvSkill } from '@/api/cv/cv.api'
import SortableList from '@/components/SortableList.vue'
import VersionSkillCategory from '@/components/VersionSkillCategory.vue'
import {
  skillBoard,
  withMovedGroup,
  withMovedSkill,
  withToggledSkill,
  withToggledTile,
} from '@/services/version-draft'
import type { SkillCategory, VersionDraft } from '@/services/version-draft'

const props = defineProps<{ draft: VersionDraft }>()
const emit = defineEmits<{
  /** The draft changed; `message` says what, when the change may be undone from it. */
  change: [draft: VersionDraft, message?: string]
}>()

const root = ref<HTMLElement | null>(null)
/** Key of a category in the list. */
const categoryOf = (group: SkillCategory): string => group.category
const board = computed(() => skillBoard(props.draft.content.skills))
const tiles = computed(() => props.draft.layout.featured_categories)

/** Hides or shows a skill, the focus staying on it. */
async function toggle(skill: CvSkill): Promise<void> {
  const next = withToggledSkill(props.draft, skill)
  const lost = tiles.value.find((tile) => !next.layout.featured_categories.includes(tile))
  const leaving = lost ? `, ${lost} quitte le haut du CV` : ''
  const text = skill.hidden
    ? `${skill.name} affichée`
    : `${skill.name} masquée dans cette version${leaving}`
  emit('change', next, text)
  await nextTick()
  // Its button went to the other list: a new element, which the browser does not focus.
  const buttons = root.value?.querySelectorAll<HTMLButtonElement>('[data-skill]') ?? []
  ;[...buttons].find((button) => button.dataset.skill === skill.name)?.focus()
}
</script>

<template>
  <div ref="root" class="skills">
    <p v-if="board.length === 0" class="hint">Le CV maître n’a aucune compétence.</p>
    <p v-else class="hint">
      Glissez pour ordonner, cliquez pour masquer ou afficher. En bleu : ce qui figure en haut du
      CV.
    </p>
    <SortableList
      class="categories"
      :items="board"
      :item-key="categoryOf"
      @move="(from, to) => emit('change', withMovedGroup(draft, from, to))"
    >
      <template #default="{ item: group, index }">
        <VersionSkillCategory
          :group="group"
          :index="index"
          :tiles="tiles"
          @toggle="toggle"
          @toggle-tile="emit('change', withToggledTile(draft, group.category))"
          @move="(from, to) => emit('change', withMovedSkill(draft, group.category, from, to))"
        />
      </template>
    </SortableList>
  </div>
</template>

<style scoped lang="scss">
.skills,
.categories {
  display: grid;
  gap: 0.5625rem;
}

.hint {
  margin: 0;
}
</style>
