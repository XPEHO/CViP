<script setup lang="ts">
/** « Profil » of the consultant: what presents them at the top of the CV, their use of AI, their sectors and interests, and their city, which is not on it. */
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Check, Plus } from '@lucide/vue'
import { listCities, saveCity } from '@/api/cv/cv.api'
import type { CvContent } from '@/api/cv/cv.api'
import { listActiveSectors } from '@/api/referentials/sectors.api'
import CvPage from '@/components/CvPage.vue'
import InfoTip from '@/components/InfoTip.vue'
import RichTextField from '@/components/RichTextField.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useCvDraft } from '@/composables/useCvDraft'
import { useSessionStore } from '@/stores/session'
import { numberOrNull } from '@/utils/form-value'
import { toggleItem } from '@/services/list'
import { scrollToElement } from '@/utils/scroll'

const cv = useCvDraft()
const consultantId = useSessionStore().user?.consultant_id ?? ''
const { status, attempt } = useActionStatus()
/** Names of the active sectors of the referential. */
const referential = ref<string[]>([])
/** Cities suggested while typing. */
const cities = ref<string[]>([])
/** City as typed since the last save, `null` when untouched. */
const typedCity = ref<string | null>(null)

const savedCity = computed(() => cv.stored.value?.city ?? '')
const city = computed({
  get: () => typedCity.value ?? savedCity.value,
  set: (value: string) => (typedCity.value = value),
})

/** The city, saved under the same « Enregistrer » as the CV. */
const cityPart = computed(() => ({
  dirty: typedCity.value !== null && typedCity.value.trim() !== savedCity.value,
  save: () =>
    attempt(async () => {
      const sent = city.value
      const saved = await saveCity(consultantId, sent.trim())
      if (cv.stored.value) cv.stored.value = { ...cv.stored.value, city: saved.city }
      // What was typed while the answer was awaited is still to save.
      if (typedCity.value === sent) typedCity.value = null
    }),
  revert: () => {
    typedCity.value = null
  },
}))

/** Sectors of the referential, and those of the CV that are no longer offered. */
const sectors = computed(() => [
  ...new Set([...referential.value, ...(cv.draft.value?.sectors ?? [])]),
])

/** Changes some values of the CV. */
function set(values: Partial<CvContent>): void {
  if (cv.draft.value) cv.edit({ ...cv.draft.value, ...values })
}

/** Adds a sector after those of the CV, or takes it out. */
function toggle(name: string): void {
  set({ sectors: toggleItem(cv.draft.value?.sectors ?? [], name) })
}

/** Loads the sectors offered; without them, those of the CV stay. */
const loadSectors = () =>
  attempt(async () => {
    referential.value = (await listActiveSectors()).map((sector) => sector.name_fr)
  })

/** Loads the cities suggested; without them the city is typed freely. */
async function loadCities(): Promise<void> {
  try {
    cities.value = await listCities()
  } catch {
    cities.value = []
  }
}

onMounted(() => Promise.all([loadSectors(), loadCities()]))

const route = useRoute()
const aiField = useTemplateRef('aiField')
// Reached from « Expertise IA » of « Mon CV »: the field is down the page.
watch(
  aiField,
  (field) => {
    if (route.hash !== '#ai-expertise' || !field) return
    field.focus()
    scrollToElement(field.$el as Element, 'center')
  },
  { once: true, flush: 'post' },
)
</script>

<template>
  <CvPage
    v-slot="{ content }"
    title="Profil"
    subtitle="Ce qui vous présente en haut du CV, et vos rubriques libres."
    :cv="cv"
    :also="cityPart"
  >
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <div class="card">
      <div class="profile__fields">
        <div class="field">
          <label for="profile-name">Prénom et nom</label>
          <input id="profile-name" :value="`${content.first_name} ${content.last_name}`" readonly />
        </div>
        <div class="field">
          <label for="profile-title">Titre</label>
          <input
            id="profile-title"
            :value="content.job_title"
            maxlength="200"
            placeholder="Votre métier en quelques mots"
            @input="set({ job_title: ($event.target as HTMLInputElement).value })"
          />
        </div>
        <div class="field">
          <label for="profile-years">Années d’expérience</label>
          <input
            id="profile-years"
            type="number"
            min="0"
            max="60"
            :value="content.years_of_experience ?? ''"
            @input="set({ years_of_experience: numberOrNull($event) })"
          />
        </div>
        <div class="field profile__city">
          <InfoTip
            id="profile-city-hint"
            label="Aide : ville"
            text="Elle n’est pas sur le CV : les commerciaux la voient dans la liste des consultants."
          >
            <label for="profile-city">Ville (facultative)</label>
          </InfoTip>
          <input
            id="profile-city"
            v-model="city"
            type="text"
            list="profile-cities"
            maxlength="100"
            autocomplete="address-level2"
            aria-describedby="profile-city-hint"
          />
          <datalist id="profile-cities">
            <option v-for="name in cities" :key="name" :value="name" />
          </datalist>
        </div>
      </div>
      <RichTextField
        id="profile-summary"
        :model-value="content.summary"
        label="Synthèse"
        :rows="5"
        hint="Trois ou quatre phrases : votre métier, vos secteurs, ce que vous savez mener."
        @update:model-value="set({ summary: $event })"
      />
      <RichTextField
        id="ai-expertise"
        ref="aiField"
        :model-value="content.ai_expertise"
        label="Expertise IA"
        :rows="5"
        hint="Votre usage professionnel de l’IA : outils, pratiques, gains obtenus en mission."
        @update:model-value="set({ ai_expertise: $event })"
      />
    </div>
    <div class="card profile__others">
      <fieldset class="profile__sectors" aria-labelledby="profile-sectors-title">
        <InfoTip
          id="profile-sectors-hint"
          label="Aide : secteurs"
          text="Choisissez ceux où vous avez travaillé : ils figurent sur votre CV."
        >
          <span id="profile-sectors-title" class="profile__sectors-title">Secteurs</span>
        </InfoTip>
        <p v-if="sectors.length === 0" class="hint">Aucun secteur au référentiel.</p>
        <label v-for="name in sectors" :key="name" class="profile__sector">
          <input
            type="checkbox"
            :value="name"
            :checked="content.sectors.includes(name)"
            aria-describedby="profile-sectors-hint"
            @change="toggle(name)"
          />
          <component
            :is="content.sectors.includes(name) ? Check : Plus"
            :size="15"
            aria-hidden="true"
          />
          {{ name }}
        </label>
      </fieldset>
      <RichTextField
        id="profile-interests"
        :model-value="content.interests"
        label="Centres d’intérêt"
        :rows="1"
        @update:model-value="set({ interests: $event })"
      />
    </div>
  </CvPage>
</template>

<style scoped lang="scss">
.profile {
  &__fields,
  &__others {
    display: grid;
    gap: 0 0.875rem;
    align-items: start;
  }

  // Name, title and years on a line, the city under the name.
  &__fields {
    grid-template-columns: repeat(2, minmax(0, 1fr)) 10.625rem;
  }

  &__city {
    grid-column: 1;
  }

  &__others {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (width <= 40rem) {
    &__fields,
    &__others {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  &__sectors {
    display: flex;
    flex-wrap: wrap;
    align-content: start;
    gap: 0.5rem;
    min-width: 0;
    margin: 0 0 0.875rem;
    padding: 0;
    border: 0;

    // The title has its own line, the pills follow.
    > :first-child {
      flex-basis: 100%;
    }
  }

  &__sectors-title {
    color: var(--color-text);
    font-size: 0.875rem;
    font-weight: 700;
  }

  // A pill that is the checkbox: the real one covers it, unseen, for the pointer and the keyboard.
  &__sector {
    display: inline-flex;
    position: relative;
    align-items: center;
    gap: 0.375rem;
    min-height: 2.25rem;
    padding: 0 0.875rem 0 0.75rem;
    border: 1px solid var(--color-border-input);
    border-radius: 999px;
    background: var(--color-surface);
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      border-color: var(--color-primary);
    }

    &:has(input:checked) {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
    }

    &:has(input:focus-visible) {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }

    input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
  }
}
</style>
