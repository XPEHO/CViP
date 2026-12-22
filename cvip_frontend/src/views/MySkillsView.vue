<script setup lang="ts">
/** "Mes compétences" page of the consultant: the skills of the master CV by category, those its experiences cite without declaring them, a panel to add or edit one and how the figures are obtained. */
import { computed, nextTick, ref } from 'vue'
import type { CvContent, CvSkill } from '@/api/cv/cv.api'
import { suggestSkills } from '@/api/referentials/skills.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import SkillEntryForm from '@/components/SkillEntryForm.vue'
import SkillList from '@/components/SkillList.vue'
import SkillSuggestions from '@/components/SkillSuggestions.vue'
import { useEntryDraft } from '@/composables/useEntryDraft'
import { useMasterCv } from '@/composables/useMasterCv'
import { useSkillLevels } from '@/composables/useSkillLevels'
import {
  skillUsage,
  suggestedSkills,
  type SkillSuggestion,
  type SkillUsage,
} from '@/services/skill-usage'
import {
  draftOfSkill,
  emptySkillDraft,
  groupSkills,
  hasSkill,
  skillNeighbour,
  skillOption,
  withMovedCategory,
  withoutSkill,
  withSkill,
  withSwappedSkills,
} from '@/services/skills'
import { countOf } from '@/services/text'
import { localDate } from '@/utils/date'

const { content, status, pending, save } = useMasterCv()
const { levels, labels } = useSkillLevels()

/** Ongoing experiences run to this date. */
const today = localDate(new Date())
const { draft, reset, guard } = useEntryDraft(emptySkillDraft)
/** Index of the skill shown in the panel, `null` when adding a new one. */
const editing = ref<number | null>(null)
/** Whether a long list of skills is shown whole. */
const expanded = ref(false)

const duplicate = computed(
  () =>
    content.value !== null &&
    draft.value.name.trim() !== '' &&
    hasSkill(content.value, draft.value.name, editing.value),
)
const usage = computed(() =>
  content.value ? skillUsage(content.value, today) : new Map<string, SkillUsage>(),
)
const suggestions = computed(() =>
  content.value ? suggestedSkills(content.value, usage.value) : [],
)
const editingName = computed(() =>
  editing.value === null ? null : (content.value?.skills[editing.value]?.name ?? null),
)
// A no-break space keeps each rank with its label when the legend wraps on a phone.
const legend = computed(() =>
  levels.value.map((level) => `${level.rank}\u00a0${level.label_fr}`).join(' · '),
)
const countText = computed(() =>
  countOf(content.value?.skills.length ?? 0, 'compétence déclarée', 'compétences déclarées'),
)
/** Referential skills matching a query, each with its category and use. */
const suggestOptions = async (query: string) => (await suggestSkills(query)).map(skillOption)

/** Opens the panel on a skill to edit, or empties it to add one, and moves the focus to its name. */
async function startEntry(index: number | null = null): Promise<void> {
  editing.value = index
  reset(index !== null && content.value ? draftOfSkill(content.value, index) : undefined)
  await nextTick()
  document.getElementById('skill-name')?.focus()
}

/** Fills the panel with a skill cited by the experiences and moves the focus to its level, the one thing left to choose. */
async function prepareSuggestion(suggestion: SkillSuggestion): Promise<void> {
  editing.value = null
  reset({ name: suggestion.name, level: null, years: suggestion.years })
  await nextTick()
  document.getElementById('skill-level')?.focus()
}

/** Saves the skill of the panel, unless it is already declared. */
async function submit(): Promise<void> {
  if (!content.value || duplicate.value) return
  const index = editing.value
  const category = index === null ? undefined : content.value.skills[index]?.category
  const done = index === null ? 'Compétence ajoutée.' : 'Compétence modifiée.'
  if (await save(withSkill(content.value, draft.value, index), done)) {
    // A new skill, or one that changed category, may be below the fold: unfold the list to show it.
    if (index === null || content.value.skills[index]?.category !== category) expanded.value = true
    editing.value = null
    reset()
  }
}

/** Keeps the panel on the skill it edits once the list has changed under it, emptying it if that skill is gone. */
function followEditing(before: readonly CvSkill[], after: readonly CvSkill[]): void {
  const edited = editing.value === null ? undefined : before[editing.value]
  if (!edited) return
  const index = after.indexOf(edited)
  if (index >= 0) {
    editing.value = index
  } else {
    editing.value = null
    reset()
  }
}

/** Saves a CV whose skills left or changed place; returns whether it succeeded. */
async function saveSkills(next: CvContent, done: string): Promise<boolean> {
  const before = content.value?.skills ?? []
  const saved = await save(next, done)
  if (saved) followEditing(before, next.skills)
  return saved
}

/** Gives the focus back to the arrow used, at the place it now has. */
async function focusArrow(kind: 'skill' | 'category', delta: number, place: number): Promise<void> {
  await nextTick()
  document.getElementById(`${kind}-${delta < 0 ? 'up' : 'down'}-${place}`)?.focus()
}

/** Removes a skill from the CV. */
async function remove(index: number): Promise<void> {
  // A second click would send the same content again, or bring back a skill just removed.
  if (!content.value || pending.value) return
  await saveSkills(withoutSkill(content.value, index), 'Compétence retirée.')
}

/** Moves a skill up or down within its category. */
async function move(index: number, delta: number): Promise<void> {
  if (!content.value || pending.value) return
  const target = skillNeighbour(content.value.skills, index, delta)
  if (target === null) return
  const next = withSwappedSkills(content.value, index, target)
  const moved = await saveSkills(next, 'Ordre enregistré.')
  await focusArrow('skill', delta, moved ? target : index)
}

/** Moves a whole category up or down. */
async function moveCategory(category: string, delta: number): Promise<void> {
  if (!content.value || pending.value) return
  const from = groupSkills(content.value.skills).findIndex((group) => group.category === category)
  const next = withMovedCategory(content.value, category, delta)
  const moved = await saveSkills(next, 'Ordre enregistré.')
  await focusArrow('category', delta, moved ? from + delta : from)
}
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Espace consultant</p>
        <h1>Mes compétences</h1>
        <p class="page-header__subtitle">
          {{ countText }}, choisies dans le référentiel commun. Elles paraissent sur le CV dans cet
          ordre.
        </p>
      </div>
    </header>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <SkillSuggestions
      v-if="suggestions.length"
      class="card"
      :suggestions="suggestions"
      @add="prepareSuggestion"
    />
    <div v-if="content" class="panel-columns">
      <div class="card">
        <p v-if="levels.length" class="legend">Niveaux : {{ legend }}</p>
        <SkillList
          v-if="content.skills.length"
          v-model:expanded="expanded"
          :skills="content.skills"
          :labels="labels"
          :usage="usage"
          @move="move"
          @move-category="moveCategory"
          @edit="startEntry"
          @remove="remove"
        />
        <p v-else class="hint">Aucune compétence déclarée pour l’instant.</p>
      </div>
      <div class="side">
        <SkillEntryForm
          v-model="draft"
          :editing="editingName"
          :duplicate="duplicate"
          :pending="pending"
          :levels="levels"
          :suggest="suggestOptions"
          @submit="submit"
          @cancel="startEntry()"
        />
        <section class="card" aria-labelledby="skill-calculation-title">
          <h2 id="skill-calculation-title">Comment c’est calculé</h2>
          <p>
            Sous chaque compétence, le nombre d’expériences et leur durée sont déduits des
            expériences de votre CV : les mois qui se chevauchent comptent une fois, et une
            expérience en cours compte jusqu’à ce mois-ci.
          </p>
          <p>
            Le niveau est déclaratif, comme les années de pratique : ce sont les années que vous
            saisissez qui figurent sur le CV.
          </p>
        </section>
      </div>
    </div>
    <ConfirmDialog
      :open="guard.asking.value"
      title="Quitter sans enregistrer ?"
      confirm-label="Quitter sans enregistrer"
      cancel-label="Rester sur la page"
      @confirm="guard.leave"
      @cancel="guard.stay"
    >
      Votre saisie dans le panneau n’est pas enregistrée : elle sera perdue si vous quittez cette
      page.
    </ConfirmDialog>
  </section>
</template>

<style scoped lang="scss">
.legend {
  margin: 0 0 0.5rem;
  color: var(--color-text-soft);
  font-size: 0.8125rem;
}

// The panels beside the list, one under the other.
.side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;

  p {
    margin: 0 0 0.5rem;
    color: var(--color-text-soft);
  }
}
</style>
