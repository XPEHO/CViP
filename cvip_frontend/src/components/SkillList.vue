<script setup lang="ts">
/** Skills of the CV grouped by category, with level, years, use in the experiences and buttons to move, edit or remove each one, or to move a whole category; a long list is folded. */
import { computed } from 'vue'
import type { CvSkill } from '@/api/cv/cv.api'
import SkillRow from '@/components/SkillRow.vue'
import { usageText, type SkillUsage } from '@/services/skill-usage'
import { groupSkills, skillKey, skillNeighbour } from '@/services/skills'

/** Skills shown while the list is folded. */
const FOLDED_SIZE = 8

const props = defineProps<{
  /** In the order of the CV. */
  skills: CvSkill[]
  /** Names of the levels by rank. */
  labels: ReadonlyMap<number, string>
  /** Use of each skill in the experiences, by skill key. */
  usage: ReadonlyMap<string, SkillUsage>
}>()
const emit = defineEmits<{
  move: [index: number, delta: number]
  moveCategory: [category: string, delta: number]
  edit: [index: number]
  remove: [index: number]
}>()
/** Whether a long list is shown whole. */
const expanded = defineModel<boolean>('expanded', { default: false })

// Folding away a single skill would save no room.
const foldable = computed(() => props.skills.length > FOLDED_SIZE + 1)

/** Each group with its skills and their use in the experiences written out (`null` when not cited). */
const groups = computed(() =>
  groupSkills(props.skills).map(({ category, skills }) => ({
    category,
    rows: skills.map(({ skill, index }, rank) => {
      const usage = props.usage.get(skillKey(skill.name))
      return {
        skill,
        index,
        cited: usage ? usageText(usage) : null,
        first: rank === 0,
        last: rank === skills.length - 1,
      }
    }),
  })),
)

/** Groups on screen: all of them, or the first skills only while the list is folded. */
const shownGroups = computed(() => {
  let room = foldable.value && !expanded.value ? FOLDED_SIZE : props.skills.length
  return groups.value.flatMap(({ category, rows }) => {
    const shown = rows.slice(0, room)
    room -= shown.length
    return shown.length ? [{ category, rows: shown }] : []
  })
})

/** Asks for the move, unfolding the list first when the skill would leave the part shown. */
function move(index: number, delta: number): void {
  const target = skillNeighbour(props.skills, index, delta)
  const shown = shownGroups.value.flatMap((group) => group.rows.map((row) => row.index))
  if (target !== null && !shown.includes(target)) expanded.value = true
  emit('move', index, delta)
}

/** Asks for the move of the category at `position`, unfolding the list first when it would leave the part shown. */
function moveCategory(position: number, delta: number): void {
  const moved = groups.value[position]
  const passed = groups.value[position + delta]
  if (!moved || !passed) return
  const above = groups.value.slice(0, position).reduce((sum, group) => sum + group.rows.length, 0)
  if (delta > 0 && above + passed.rows.length >= FOLDED_SIZE) expanded.value = true
  emit('moveCategory', moved.category, delta)
}
</script>

<template>
  <div>
    <div class="skill-list">
      <div v-for="(group, g) in shownGroups" :key="group.category" class="skill-group">
        <div class="skill-group__header">
          <h2 :id="`skill-group-${g}`" class="skill-group__title">{{ group.category }}</h2>
          <template v-if="groups.length > 1">
            <button
              :id="`category-up-${g}`"
              type="button"
              class="btn btn--small"
              :aria-label="`Monter la catégorie ${group.category}`"
              :aria-disabled="g === 0"
              @click="moveCategory(g, -1)"
            >
              ↑
            </button>
            <button
              :id="`category-down-${g}`"
              type="button"
              class="btn btn--small"
              :aria-label="`Descendre la catégorie ${group.category}`"
              :aria-disabled="g === groups.length - 1"
              @click="moveCategory(g, 1)"
            >
              ↓
            </button>
          </template>
        </div>
        <ol class="skill-group__rows" :aria-labelledby="`skill-group-${g}`">
          <li
            v-for="{ skill, index, cited, first, last } in group.rows"
            :key="skill.name"
            class="skill-group__item"
          >
            <SkillRow
              :skill="skill"
              :index="index"
              :labels="labels"
              :cited="cited"
              :first="first"
              :last="last"
              @move="move(index, $event)"
              @edit="emit('edit', index)"
              @remove="emit('remove', index)"
            />
          </li>
        </ol>
      </div>
    </div>
    <button
      v-if="foldable"
      type="button"
      class="skill-list__more"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{
        expanded
          ? 'Réduire la liste'
          : `Afficher les ${skills.length - FOLDED_SIZE} autres compétences`
      }}
    </button>
  </div>
</template>

<style scoped lang="scss">
// Groups and rows share the columns of the list (subgrid): the level column is as wide as its longest
// meter, so dots and years line up from one row to the next; the buttons go under them.
.skill-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  column-gap: 1rem;

  // On a phone the name takes its own line, the level and years under it.
  @media (width <= 40rem) {
    grid-template-columns: auto minmax(0, 1fr);
  }
}

.skill-group,
.skill-group__rows,
.skill-group__item {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
}

.skill-group {
  &__header {
    display: flex;
    grid-column: 1 / -1;
    align-items: center;
    gap: 0.25rem;
    margin-top: 1rem;
  }

  &__title {
    flex: 1;
    margin: 0;
    color: var(--color-muted);
    font-size: 0.8125rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  &__rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }
}

.skill-list__more {
  min-height: 2.75rem;
  margin-top: 0.5rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-primary);
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}
</style>
