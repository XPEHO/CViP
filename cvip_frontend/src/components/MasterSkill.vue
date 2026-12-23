<script setup lang="ts">
/** Skill of the master CV in « Compétences »: its handle, its use, its level, its declared years and its removal. */
import { X } from '@lucide/vue'
import type { CvSkill } from '@/api/cv/cv.api'
import SortGrip from '@/components/SortGrip.vue'
import { levelText, MAX_SKILL_LEVEL } from '@/services/skills'

defineProps<{
  skill: CvSkill
  /** Position in its category, for the handle. */
  index: number
  /** Names of the levels by rank. */
  labels: ReadonlyMap<number, string>
  /** Use in the experiences written out, `null` when not cited. */
  cited: string | null
}>()
const emit = defineEmits<{
  level: [level: number]
  years: [years: number | null]
  remove: []
}>()

/** Ranks of the scale. */
const RANKS = Array.from({ length: MAX_SKILL_LEVEL }, (_, i) => i + 1)

/** Takes the years typed: whole, within a career, or none; anything else puts the stored value back. */
function onYears(event: Event, current: number | null): void {
  const field = event.target as HTMLInputElement
  const years = field.value === '' ? null : Number(field.value)
  if (field.validity.valid && (years === null || Number.isInteger(years))) emit('years', years)
  else field.value = current === null ? '' : String(current)
}
</script>

<template>
  <div class="skill" :data-skill="skill.name">
    <div class="skill__name">
      <SortGrip :label="skill.name" :index="index" />
      <span>
        <b>{{ skill.name }}</b>
        <span v-if="cited" class="entry-detail">{{ cited }}</span>
      </span>
    </div>
    <fieldset class="skill__levels" :aria-label="`Niveau, ${skill.name}`">
      <button
        v-for="rank in RANKS"
        :key="rank"
        type="button"
        :class="{ on: rank <= (skill.level ?? 0) }"
        :aria-pressed="rank === skill.level"
        :aria-label="labels.get(rank) ?? `Niveau ${rank}/${MAX_SKILL_LEVEL}`"
        :title="labels.get(rank)"
        @click="emit('level', rank)"
      >
        <span aria-hidden="true" />
      </button>
    </fieldset>
    <span :class="['skill__level', { 'skill__level--none': skill.level === null }]">{{
      skill.level === null ? 'À choisir' : levelText(skill.level, labels)
    }}</span>
    <label class="skill__years">
      <input
        type="number"
        inputmode="numeric"
        min="0"
        max="60"
        placeholder="0"
        :value="skill.years ?? ''"
        :aria-label="`Années de pratique, ${skill.name}`"
        @change="onYears($event, skill.years)"
      />
      <span>{{ (skill.years ?? 0) > 1 ? 'ans' : 'an' }}</span>
    </label>
    <button
      type="button"
      class="btn btn--icon skill__remove"
      :aria-label="`Retirer ${skill.name}`"
      @click="emit('remove')"
    >
      <X aria-hidden="true" :size="16" />
    </button>
  </div>
</template>

<style scoped lang="scss">
.skill {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 5.5rem 4.5rem 2.125rem;
  align-items: center;
  gap: 0.4375rem;
  min-height: 2.875rem;
  padding: 0.25rem 0.375rem;
  border-top: 1px solid var(--color-border-soft);

  &:hover,
  &:focus-within {
    background: var(--color-surface-muted);
  }

  // Set by « Voir », to show where the skill is.
  &.flash {
    animation: flash 1.8s ease-out;
  }

  &__name {
    display: flex;
    align-items: center;
    gap: 0.1875rem;
    min-width: 0;
    overflow-wrap: anywhere;

    b {
      font-weight: 600;
    }
  }

  &__levels {
    display: flex;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;

    button {
      display: grid;
      width: 1.625rem;
      height: 2rem;
      padding: 0 0.09375rem;
      border: 0;
      background: none;
      place-items: center;
      cursor: pointer;

      span {
        width: 100%;
        height: 0.5625rem;
        border: 1px solid #7d8fab;
        border-radius: 2px;
        background: #fff;
      }

      &.on span {
        border-color: var(--color-primary);
        background: var(--color-primary);
      }
    }
  }

  &__level {
    font-size: 0.875rem;

    &--none {
      color: var(--color-warning);
      font-weight: 700;
    }
  }

  // One grey pill: the number typed, then its unit.
  &__years {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.3125rem;
    height: 2.125rem;
    padding: 0 0.5625rem;
    border-radius: var(--radius-sm);
    background: #eff3f9;
    font-size: 0.875rem;
    cursor: text;

    &:hover {
      background: #e3ebf6;
    }

    &:focus-within {
      background: var(--color-surface);
      box-shadow: 0 0 0 2px var(--color-primary);
    }

    input {
      width: 1.625rem;
      min-height: 0;
      padding: 0;
      border: 0;
      background: none;
      color: var(--color-text);
      font-size: 0.875rem;
      font-weight: 700;
      text-align: right;
      outline: 0;
      appearance: textfield;

      &::-webkit-inner-spin-button {
        margin: 0;
        appearance: none;
      }
    }

    span {
      width: 1.4375rem;
    }
  }

  // The name and the removal, then the level and the years, which wrap when the line is too short.
  @media (width <= 40rem) {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.375rem;

    &__name {
      flex: 1 0 calc(100% - 2.625rem);
    }

    &__remove {
      order: 1;
    }

    padding-block: 0.5625rem;

    &__levels {
      order: 2;
      margin-left: 0.25rem;

      button {
        width: 1.5rem;
      }
    }

    &__level {
      order: 3;
    }

    // Short of the column of the removal, above.
    &__years {
      order: 4;
      width: 4.5rem;
      margin-right: 2.625rem;
      margin-left: auto;
    }
  }
}

@keyframes flash {
  0%,
  45% {
    background: #dbe8ff;
  }
}
</style>
