<script setup lang="ts">
/** "Mes compétences" page of the consultant: the skills of the master CV in their order, those its experiences cite without declaring them, and a panel to add or edit one. */
import { computed, nextTick, ref } from 'vue'
import { suggestSkills } from '@/api/referentials/skills.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import SkillEntryForm from '@/components/SkillEntryForm.vue'
import SkillList from '@/components/SkillList.vue'
import SkillSuggestions from '@/components/SkillSuggestions.vue'
import { useEntryDraft } from '@/composables/useEntryDraft'
import { useMasterCv } from '@/composables/useMasterCv'
import { useSkillLevels } from '@/composables/useSkillLevels'
import { moveItem } from '@/services/list'
import {
  skillUsage,
  suggestedSkills,
  type SkillSuggestion,
  type SkillUsage,
} from '@/services/skill-usage'
import { draftOfSkill, emptySkillDraft, hasSkill, withoutSkill, withSkill } from '@/services/skills'
import { countOf } from '@/services/text'
import { localDate } from '@/utils/date'

const { content, status, pending, save } = useMasterCv()
const { levels, labels } = useSkillLevels()

/** Ongoing experiences run to this date. */
const today = localDate(new Date())
const { draft, reset, guard } = useEntryDraft(emptySkillDraft)
/** Index of the skill shown in the panel, `null` when adding a new one. */
const editing = ref<number | null>(null)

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

/** Names of the referential skills matching what the consultant types. */
async function suggestNames(query: string): Promise<string[]> {
  return (await suggestSkills(query)).map((skill) => skill.name)
}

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
  const done = editing.value === null ? 'Compétence ajoutée.' : 'Compétence modifiée.'
  if (await save(withSkill(content.value, draft.value, editing.value), done)) {
    editing.value = null
    reset()
  }
}

/** Removes a skill from the CV. */
async function remove(index: number): Promise<void> {
  if (content.value) await save(withoutSkill(content.value, index), 'Compétence retirée.')
}

/** Moves a skill up or down, then gives the focus back to the button used, at its new place. */
async function move(index: number, delta: number): Promise<void> {
  const target = index + delta
  if (!content.value || pending.value || target < 0 || target >= content.value.skills.length) return
  const skills = moveItem(content.value.skills, index, delta)
  await save({ ...content.value, skills }, 'Ordre enregistré.')
  await nextTick()
  document.getElementById(`skill-${delta < 0 ? 'up' : 'down'}-${target}`)?.focus()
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
          :skills="content.skills"
          :labels="labels"
          :usage="usage"
          @move="move"
          @edit="startEntry"
          @remove="remove"
        />
        <p v-else class="hint">Aucune compétence déclarée pour l’instant.</p>
      </div>
      <SkillEntryForm
        v-model="draft"
        :editing="editingName"
        :duplicate="duplicate"
        :pending="pending"
        :levels="levels"
        :suggest="suggestNames"
        @submit="submit"
        @cancel="startEntry()"
      />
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
</style>
