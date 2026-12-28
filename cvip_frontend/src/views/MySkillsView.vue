<script setup lang="ts">
/** « Compétences » of the consultant: the skills of the master CV by category, in the order of the CV, each change saved at once. */
import { computed, nextTick, ref } from 'vue'
import { ChevronDown, CircleMinus } from '@lucide/vue'
import type { CvContent, CvSkill } from '@/api/cv/cv.api'
import { resolveSkill } from '@/api/referentials/skills.api'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CvPage from '@/components/CvPage.vue'
import SkillCategory from '@/components/SkillCategory.vue'
import SkillSearch from '@/components/SkillSearch.vue'
import SortableList from '@/components/SortableList.vue'
import { useAsked } from '@/composables/useAsked'
import { useCvDraft } from '@/composables/useCvDraft'
import { useSkillLevels } from '@/composables/useSkillLevels'
import { useToast } from '@/composables/useToast'
import { skillUsage, suggestedSkills, usageText } from '@/services/skill-usage'
import {
  groupSkills,
  skillKey,
  withMovedCategory,
  withMovedSkill,
  withoutSkill,
  withSkill,
} from '@/services/skills'
import type { SkillGroup } from '@/services/skills'
import { countOf } from '@/services/text'
import { localDate } from '@/utils/date'
import { errorMessage } from '@/utils/errors/error-message'
import { scrollToElement } from '@/utils/scroll'

const cv = useCvDraft()
const toast = useToast()
const { labels } = useSkillLevels()
/** Ongoing experiences run to this date. */
const today = localDate(new Date())
/** Name of the skill to remove, once confirmed. */
const removing = ref<string | null>(null)

const skills = computed(() => cv.draft.value?.skills ?? [])
const groups = computed(() => groupSkills(skills.value))
const usage = computed(() =>
  cv.draft.value ? skillUsage(cv.draft.value, today) : new Map<string, never>(),
)
const cited = computed(() =>
  cv.draft.value ? suggestedSkills(cv.draft.value, usage.value).map(({ name }) => name) : [],
)
const subtitle = computed(
  () =>
    `${countOf(skills.value.length, 'compétence', 'compétences')}. Chaque changement est enregistré tout de suite.`,
)

/** Whether what the experiences say of each skill is shown. */
const explained = ref(false)
/** Use of a skill written out, when asked for. */
const citedText = (skill: CvSkill): string | null => {
  if (!explained.value) return null
  const use = usage.value.get(skillKey(skill.name))
  return use ? usageText(use) : null
}

// « Créer » sends here to type a skill.
useAsked(
  async (what) => {
    if (what !== 'ajouter') return
    await nextTick()
    document.getElementById('skill-search')?.focus()
  },
  () => cv.draft.value !== null,
)

/** Saves a change of the CV; `done` says it, with « Annuler ». */
async function apply(change: (content: CvContent) => CvContent, done?: string): Promise<void> {
  const content = cv.draft.value
  if (!content) return
  // The message on screen would undo this change instead of its own.
  toast.dismiss()
  if ((await cv.apply(change(content))) && done) toast.show(done, cv.stepBack)
}

/** Changes some values of a skill. */
const change = (index: number, values: Partial<CvSkill>) =>
  apply((content) => ({
    ...content,
    skills: content.skills.map((skill, i) => (i === index ? { ...skill, ...values } : skill)),
  }))

/** Adds a skill to the CV, its level still to choose. */
const add = (name: string) =>
  apply(
    (content) => withSkill(content, { name, level: null, years: null }),
    `${name} ajoutée. Indiquez votre niveau.`,
  )

/** Creates a skill in the referential, in the category chosen, then adds it to the CV. */
async function create(name: string, categoryId: string | null): Promise<void> {
  try {
    const skill = await resolveSkill(name, categoryId)
    // The referential may know the name typed under another one, which the CV already holds.
    if (skills.value.some((held) => skillKey(held.name) === skillKey(skill.name)))
      toast.show(`${skill.name} est déjà sur votre CV`)
    else await add(skill.name)
  } catch (error) {
    toast.show(errorMessage(error))
  }
}

/** Position of a skill of the CV. */
const indexOf = (name: string): number => skills.value.findIndex((skill) => skill.name === name)

/** Takes the skill confirmed out of the CV. */
async function remove(): Promise<void> {
  const name = removing.value
  removing.value = null
  if (name === null || indexOf(name) === -1) return
  await apply((content) => withoutSkill(content, indexOf(name)), `${name} retirée de votre CV`)
}

/** Brings a skill into view and gives the focus to its level. */
async function see(name: string): Promise<void> {
  await nextTick()
  const row = [...document.querySelectorAll<HTMLElement>('[data-skill]')].find(
    (element) => element.dataset.skill === name,
  )
  if (!row) return
  scrollToElement(row, 'center')
  row.classList.remove('flash')
  // Read to restart the animation on a skill shown twice.
  row.getBoundingClientRect()
  row.classList.add('flash')
  row.querySelector<HTMLElement>('fieldset button')?.focus({ preventScroll: true })
}

/** Key of a category in the list. */
const categoryKey = (group: SkillGroup): string => group.category

/** Moves a category among the others. */
const moveCategory = (from: number, to: number) =>
  apply(
    (content) => withMovedCategory(content, groups.value[from]!.category, to - from),
    'Ordre enregistré',
  )

/** Moves a skill within its category. */
const moveSkill = (category: string, from: number, to: number) =>
  apply((content) => withMovedSkill(content, category, from, to), 'Ordre enregistré')
</script>

<template>
  <CvPage title="Compétences" :subtitle="subtitle" :cv="cv" immediate>
    <SkillSearch
      :skills="skills"
      :labels="labels"
      :cited="cited"
      @add="add"
      @create="create"
      @see="see"
    />
    <div class="hint-bar skills-order">
      <p class="hint">Glissez une compétence ou une catégorie : votre CV suit cet ordre.</p>
      <button
        type="button"
        class="btn btn--quiet btn--small"
        aria-controls="calculation"
        :aria-expanded="explained"
        @click="explained = !explained"
      >
        Ce que dit mon parcours<ChevronDown aria-hidden="true" :size="14" />
      </button>
    </div>
    <div v-if="explained" id="calculation" class="calculation">
      <p>
        Sous chaque compétence, le nombre d’expériences et leur durée sont déduits des expériences
        de votre CV : les mois qui se chevauchent comptent une fois, et une expérience en cours
        compte jusqu’à ce mois-ci.
      </p>
      <p>
        Le niveau est déclaratif, comme les années de pratique : ce sont les années que vous
        saisissez qui figurent sur le CV.
      </p>
    </div>
    <p v-if="skills.length === 0" class="card empty">Aucune compétence pour l’instant.</p>
    <SortableList class="skills" :items="groups" :item-key="categoryKey" @move="moveCategory">
      <template #default="{ item: group, index }">
        <SkillCategory
          class="skills__category"
          :group="group"
          :index="index"
          :labels="labels"
          :cited="citedText"
          @move="(from, to) => moveSkill(group.category, from, to)"
          @change="change"
          @remove="removing = $event"
        />
      </template>
    </SortableList>
  </CvPage>
  <ConfirmDialog
    :open="removing !== null"
    title="Retirer cette compétence ?"
    confirm-label="Retirer la compétence"
    :confirm-icon="CircleMinus"
    @confirm="remove"
    @cancel="removing = null"
  >
    <p>
      <b>{{ removing }}</b> quitte votre CV, avec son niveau et ses années. Les commerciaux ne vous
      trouveront plus en la cherchant.
    </p>
  </ConfirmDialog>
</template>

<style scoped lang="scss">
.skills-order {
  margin-bottom: 0.75rem;

  // Its text, not its invisible padding, lines up with the edges of the page.
  .btn {
    margin-inline: -0.5625rem;
  }

  [aria-expanded='true'] svg {
    rotate: 180deg;
  }
}

.calculation {
  margin-bottom: 1rem;
  font-size: 0.875rem;

  p {
    max-width: 44rem;
    margin: 0.5rem 0 0;
  }
}

// Two columns where each is wide enough for a skill on one line.
.skills {
  columns: 32rem 2;
  column-gap: 1rem;

  :deep(> li) {
    padding-bottom: 1rem;
    break-inside: avoid;
  }
}
</style>
