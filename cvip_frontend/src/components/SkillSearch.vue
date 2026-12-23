<script setup lang="ts">
/** « Ajouter une compétence »: one search in the referential, which says what the CV already holds, and creates what is unknown. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Eye, Plus } from '@lucide/vue'
import type { CvSkill } from '@/api/cv/cv.api'
import { suggestSkills } from '@/api/referentials/skills.api'
import type { SkillSuggestion } from '@/api/referentials/skills.api'
import { levelText, OTHER_SKILLS, skillKey } from '@/services/skills'
import { countOf } from '@/services/text'

const props = defineProps<{
  /** Skills of the CV. */
  skills: readonly CvSkill[]
  /** Names of the levels by rank. */
  labels: ReadonlyMap<number, string>
  /** Skills the experiences cite without the CV declaring them. */
  cited: readonly string[]
}>()
const emit = defineEmits<{
  add: [name: string]
  /** Shows a skill the CV already holds. */
  see: [name: string]
}>()

/** Time without typing before the referential is asked, in milliseconds. */
const DELAY = 250
/** Most results shown. */
const RESULTS = 6

const query = ref('')
/** Results of `searched`, `null` while the referential has not answered for what is typed. */
const found = ref<SkillSuggestion[] | null>(null)
const failed = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

const typed = computed(() => query.value.trim())

watch(typed, (value) => {
  clearTimeout(timer)
  found.value = null
  failed.value = false
  if (!value) return
  timer = setTimeout(async () => {
    try {
      const results = await suggestSkills(value, RESULTS)
      // An answer to what has been typed since is dropped.
      if (value === typed.value) found.value = results
    } catch {
      if (value === typed.value) failed.value = true
    }
  }, DELAY)
})
onBeforeUnmount(() => clearTimeout(timer))

/** Skill of the CV of this name. */
const held = (name: string): CvSkill | undefined =>
  props.skills.find((skill) => skillKey(skill.name) === skillKey(name))

/** Line under a result: what the CV says of it, or its category and use. */
function detail({ name, category, consultant_count }: SkillSuggestion): string {
  const skill = held(name)
  if (!skill) {
    const used = countOf(consultant_count, 'consultant', 'consultants')
    return `${category ?? OTHER_SKILLS}, ${used}`
  }
  const level = skill.level === null ? 'niveau à choisir' : levelText(skill.level, props.labels)
  return skill.years === null ? level : `${level}, ${countOf(skill.years, 'an', 'ans')}`
}

/** Whether the typed name is one that neither the referential nor the CV has. */
const unknown = computed(
  () =>
    found.value !== null &&
    // Beside results, two letters are still the start of a search rather than a new name.
    typed.value.length > (found.value.length > 0 ? 2 : 1) &&
    !held(typed.value) &&
    !found.value.some(({ name }) => skillKey(name) === skillKey(typed.value)),
)

/** Adds a skill and empties the search. */
function add(name: string): void {
  query.value = ''
  emit('add', name)
}

/** Enter takes the skill typed: shown if held, added if it is exactly one of the results, created if there is none. */
function submit(): void {
  const skill = held(typed.value)
  if (skill) return emit('see', skill.name)
  const exact = found.value?.find(({ name }) => skillKey(name) === skillKey(typed.value))
  if (exact) add(exact.name)
  else if (unknown.value && found.value?.length === 0) add(typed.value)
}
</script>

<template>
  <form class="card search" @submit.prevent="submit">
    <div class="search__field">
      <label for="skill-search">Ajouter une compétence</label>
      <input
        id="skill-search"
        v-model="query"
        maxlength="200"
        autocomplete="off"
        placeholder="Commencez à taper : Kafka, Scrum…"
      />
      <p class="visually-hidden" role="status">
        {{ found ? countOf(found.length, 'résultat', 'résultats') : '' }}
      </p>
      <p v-if="failed" class="message message--error" role="alert">
        Le référentiel des compétences ne répond pas.
      </p>
      <ul v-if="found?.length" class="results">
        <li v-for="result in found" :key="result.id">
          <span class="results__name">
            <b>{{ result.name }}</b>
            <span class="entry-detail">{{ detail(result) }}</span>
          </span>
          <span v-if="held(result.name)" class="badge badge--success">Déjà dans votre CV</span>
          <button
            v-if="held(result.name)"
            type="button"
            class="btn btn--quiet"
            :aria-label="`Voir ${result.name} dans votre CV`"
            @click="emit('see', held(result.name)!.name)"
          >
            <Eye aria-hidden="true" :size="16" />Voir
          </button>
          <button
            v-else
            type="button"
            class="btn"
            :aria-label="`Ajouter ${result.name}`"
            @click="add(result.name)"
          >
            <Plus aria-hidden="true" :size="15" />Ajouter
          </button>
        </li>
      </ul>
      <div v-if="unknown" class="search__create">
        <p>
          <b>{{ found?.length ? 'Aucune ne convient ?' : `« ${typed} » n’existe pas encore.` }}</b>
          Créez-la : elle rejoint votre CV tout de suite, et le référentiel commun.
        </p>
        <button type="button" class="btn" @click="add(typed)">
          <Plus aria-hidden="true" :size="15" />Créer « {{ typed }} »
        </button>
      </div>
    </div>
    <div v-if="cited.length" class="search__cited">
      <h2 id="cited-title">Citées dans votre parcours</h2>
      <ul aria-labelledby="cited-title">
        <li v-for="name in cited" :key="name">
          <button
            type="button"
            class="search__chip"
            :aria-label="`Ajouter ${name}, citée dans votre parcours`"
            @click="emit('add', name)"
          >
            <Plus aria-hidden="true" :size="13" />{{ name }}
          </button>
        </li>
      </ul>
    </div>
  </form>
</template>

<style scoped lang="scss">
.search {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(12.5rem, 2fr);
  gap: 1rem 2rem;

  &:not(:has(.search__cited)) {
    grid-template-columns: minmax(0, 1fr);
  }

  @media (width <= 48rem) {
    grid-template-columns: minmax(0, 1fr);
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;

    label {
      color: var(--color-text);
      font-size: 0.875rem;
      font-weight: 700;
    }
  }

  &__create {
    padding: 0.75rem 0.875rem;
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
    color: var(--color-primary-ink);

    p {
      margin: 0 0 0.625rem;
    }

    b {
      color: inherit;
    }
  }

  &__chip {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    min-height: 2rem;
    padding: 0.1875rem 0.6875rem;
    border: 1px solid #b9c6d8;
    border-radius: 1rem;
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      border-color: var(--color-primary);
    }
  }

  &__cited {
    h2 {
      margin: 0 0 0.5rem;
      font-size: 0.875rem;
    }

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  }
}

.results {
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  list-style: none;

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem 0.625rem;
    min-height: 3.25rem;
    padding: 0.4375rem 0.625rem 0.4375rem 0.875rem;
  }

  li + li {
    border-top: 1px solid var(--color-border-soft);
  }

  &__name {
    flex: 1;
    min-width: 8rem;
  }
}
</style>
