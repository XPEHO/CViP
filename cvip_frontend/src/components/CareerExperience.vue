<script setup lang="ts">
/** Experience of the master CV in « Parcours »: one line to move it, unfolded to type it. */
import { computed, ref, useTemplateRef, watch } from 'vue'
import { ChevronDown, Copy, Merge, Trash2 } from '@lucide/vue'
import { CONTRACT_LABELS } from '@/api/cv/cv.api'
import type { CvExperience, CvMission, ExperienceContract } from '@/api/cv/cv.api'
import { suggestSkillNames } from '@/api/referentials/skills.api'
import MonthField from '@/components/MonthField.vue'
import RichTextField from '@/components/RichTextField.vue'
import SkillPicker from '@/components/SkillPicker.vue'
import SortGrip from '@/components/SortGrip.vue'
import {
  clientName,
  contractWords,
  experienceName,
  isIncomplete,
  NO_MISSION,
} from '@/services/career'
import { formatMonth } from '@/utils/date'
import { textOrNull } from '@/utils/form-value'

const props = defineProps<{
  experience: CvExperience
  /** Key of the experience, for the ids of its fields. */
  id: string
  /** Position in its block, for the handle. */
  index: number
  open: boolean
  /** Whether the end date must be filled. */
  endRequired: boolean
  /** Whether the same mission seems to be twice on the CV. */
  twice?: boolean
}>()
const emit = defineEmits<{
  toggle: []
  /** Some values of the experience changed; `field` names the one typed. */
  change: [values: Partial<CvExperience>, field: string]
  remove: []
  /** Asks to leave only one of the two missions. */
  reunite: []
  /** The two missions are different. */
  apart: []
}>()

const mission = computed(() => props.experience.kind === 'mission')
/** Whether a commercial entered the mission: only what the consultant writes about it changes here. */
const linked = computed(() => props.experience.mission?.linked ?? false)
/** Whether the client is one of the referential, which is not typed. */
const knownClient = computed(() => !!props.experience.mission?.client_id)
const name = computed(() => experienceName(props.experience))
/** What the CV shows of a client it does not name as such; empty otherwise. */
const citation = computed(() => {
  const { company } = props.experience
  if (!knownClient.value || company === clientName(props.experience)) return ''
  const subject = linked.value ? 'ce client' : 'il'
  return company
    ? `Sur le CV, ${subject} apparaît comme « ${company} ».`
    : `Sur le CV, ${subject} n’est pas nommé.`
})
/** Line under the name: the months, then the terms. */
const period = computed(() => {
  const { start_date: start, end_date: end, contract } = props.experience
  if (!start) return 'Dates à compléter'
  // Only a mission runs on: a previous experience without an end has one still to be typed.
  const open = mission.value ? 'En cours' : '?'
  const last = end ? formatMonth(end) : open
  return `${formatMonth(start)} – ${last}${contractWords(contract)}`
})

/** Whether the mission still runs: unticked before its end is typed. */
const running = ref(props.experience.end_date === null)
/** End date last typed here, to tell it from one an undo or a reload put back. */
let typedEnd: string | null | undefined
watch(
  () => props.experience.end_date,
  (end) => {
    // Emptying the field while typing must not tick the box again.
    if (end) running.value = false
    else if (typedEnd !== end) running.value = true
    typedEnd = undefined
  },
)

/** Changes the end date; `null` while it is empty. */
function setEnd(end: string | null): void {
  typedEnd = end
  emit('change', { end_date: end }, 'end_date')
}

/** Ticks or unticks « J’y travaille toujours ». */
function setRunning(value: boolean): void {
  running.value = value
  if (value) setEnd(null)
}

/** Changes some values of the mission. */
function setMission(values: Partial<CvMission>, field: string): void {
  emit('change', { mission: { ...NO_MISSION, ...props.experience.mission, ...values } }, field)
}

/** Changes the terms of a previous experience. */
function setContract(value: string): void {
  emit('change', { contract: (value || undefined) as ExperienceContract | undefined }, 'contract')
}

const picker = useTemplateRef<InstanceType<typeof SkillPicker>>('picker')
defineExpose({
  /** Adds the skill still being typed, before a save. */
  commit: () => picker.value?.commit(),
})
</script>

<template>
  <div :class="['career', 'item-box', { 'career--open': open }]">
    <div class="career__head">
      <SortGrip :label="name" :index="index" />
      <button
        :id="`toggle-${id}`"
        type="button"
        class="career__toggle"
        :aria-expanded="open"
        @click="emit('toggle')"
      >
        <span class="career__title">
          <strong>{{ name }}</strong>
          <span class="entry-detail">{{ period }}</span>
        </span>
        <span v-if="mission && !linked" class="badge">Ajoutée par vous</span>
        <span v-if="isIncomplete(experience)" class="badge badge--warning">À compléter</span>
        <ChevronDown class="career__chevron" aria-hidden="true" :size="18" />
      </button>
    </div>
    <div v-if="open" class="career__body">
      <div v-if="twice" class="alert career__twice">
        <p>
          <b>Cette mission semble figurer deux fois.</b> Une fois ajoutée par vous, une fois saisie
          par votre commercial.
        </p>
        <div class="actions">
          <button type="button" class="btn btn--primary" @click="emit('reunite')">
            <Merge aria-hidden="true" :size="16" />Réunir
          </button>
          <button type="button" class="btn" @click="emit('apart')">
            <Copy aria-hidden="true" :size="16" />Garder les deux
          </button>
        </div>
      </div>
      <p v-if="linked" class="hint">
        Projet « {{ experience.mission?.project_name }} ». Le poste, le client et les dates viennent
        de la mission : demandez à {{ experience.mission?.owner_name }} pour les corriger.
        {{ citation }}
      </p>
      <p v-else-if="knownClient" class="hint">
        Client : {{ clientName(experience) }}. {{ citation }}
      </p>
      <div v-if="!linked" class="field-row">
        <div class="field">
          <label :for="`title-${id}`">Poste</label>
          <input
            :id="`title-${id}`"
            :value="experience.title"
            required
            maxlength="200"
            @input="emit('change', { title: ($event.target as HTMLInputElement).value }, 'title')"
          />
        </div>
        <div v-if="!knownClient" class="field">
          <label :for="`company-${id}`">{{ mission ? 'Client' : 'Entreprise' }}</label>
          <input
            :id="`company-${id}`"
            :value="experience.company"
            required
            maxlength="200"
            @input="
              emit('change', { company: ($event.target as HTMLInputElement).value }, 'company')
            "
          />
        </div>
        <div v-if="mission" class="field">
          <label :for="`project-${id}`">Projet (facultatif)</label>
          <input
            :id="`project-${id}`"
            :value="experience.mission?.project_name"
            maxlength="200"
            @input="setMission({ project_name: textOrNull($event) }, 'project_name')"
          />
        </div>
      </div>
      <div v-if="!linked" class="career__dates">
        <div v-if="!mission" class="field">
          <label :for="`contract-${id}`">Alternance ou stage (facultatif)</label>
          <select
            :id="`contract-${id}`"
            :value="experience.contract ?? ''"
            @change="setContract(($event.target as HTMLSelectElement).value)"
          >
            <option value="">Ni l’un ni l’autre</option>
            <option v-for="(label, value) in CONTRACT_LABELS" :key="value" :value="value">
              {{ label }}
            </option>
          </select>
        </div>
        <MonthField
          :id="`start-${id}`"
          label="Début"
          required
          :model-value="experience.start_date"
          @update:model-value="emit('change', { start_date: $event }, 'start_date')"
        />
        <MonthField
          v-if="!mission || !running"
          :id="`end-${id}`"
          label="Fin"
          :required="mission || endRequired"
          :model-value="experience.end_date ?? ''"
          @update:model-value="setEnd($event || null)"
        />
      </div>
      <label v-if="mission && !linked" class="check">
        <input
          type="checkbox"
          :checked="running"
          @change="setRunning(($event.target as HTMLInputElement).checked)"
        />
        J’y travaille toujours
      </label>
      <div v-if="mission" class="field">
        <label :for="`team-${id}`">Contexte de l’équipe (facultatif)</label>
        <input
          :id="`team-${id}`"
          :value="experience.mission?.team_context"
          maxlength="500"
          placeholder="Équipe agile de 8 personnes"
          @input="setMission({ team_context: textOrNull($event) }, 'team_context')"
        />
      </div>
      <RichTextField
        :id="`description-${id}`"
        label="Ce que vous avez réalisé"
        placeholder="Une phrase par résultat"
        :rows="5"
        :model-value="experience.description"
        @update:model-value="emit('change', { description: $event }, 'description')"
      />
      <SkillPicker
        :id="`skills-${id}`"
        ref="picker"
        label="Compétences utilisées"
        :suggest="suggestSkillNames"
        :model-value="experience.skills"
        @update:model-value="emit('change', { skills: $event }, 'skills')"
      />
      <button
        v-if="!linked"
        type="button"
        class="btn btn--danger btn--small"
        @click="emit('remove')"
      >
        <Trash2 aria-hidden="true" :size="16" />{{
          mission ? 'Supprimer cette mission' : 'Supprimer cette expérience'
        }}
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.career {
  &--open {
    border-color: var(--color-primary);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  &__toggle {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    min-height: 2.25rem;
    padding: 0.25rem 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  &__title {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.625rem;
    min-width: 0;

    strong {
      font-size: 1rem;
      font-weight: 800;
      overflow-wrap: anywhere;
    }
  }

  &__chevron {
    flex: none;
    color: var(--color-muted);
  }

  &__body {
    padding-top: 0.875rem;

    > .hint {
      margin: 0 0 0.875rem;
    }
  }

  &__twice p {
    margin: 0 0 0.625rem;
  }

  .check {
    margin-bottom: 0.875rem;
  }

  &__dates {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 0.75rem;
  }

  // On a phone, the mark goes under the period: beside the title, it would squeeze it.
  @media (width <= 40rem) {
    &__toggle {
      flex-wrap: wrap;
      row-gap: 0.25rem;
    }

    &__title {
      flex-basis: calc(100% - 2rem);
    }

    .badge {
      order: 1;
    }

    &__dates {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
</style>
