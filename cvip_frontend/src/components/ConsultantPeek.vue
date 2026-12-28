<script setup lang="ts">
/** Quick view of a consultant beside the list (a sheet at the bottom of a phone): profile, latest versions and what to do next. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowUpRight, Award, ChevronDown, ChevronUp, Eye, FilePlus, MapPin, X } from '@lucide/vue'
import type { ConsultantSummary, VersionSummary } from '@/api/cv/cv.api'
import CvPreviewButton from '@/components/CvPreviewButton.vue'
import PersonAvatar from '@/components/PersonAvatar.vue'
import SkillBadges from '@/components/SkillBadges.vue'
import { RouteName } from '@/router/route-name'
import { useStaleDelay } from '@/composables/useStaleDelay'
import { freshestDate, freshnessText, isStale } from '@/services/cv-freshness'
import { fullName } from '@/services/person'
import { countOf } from '@/services/text'

const props = defineProps<{
  consultant: ConsultantSummary
  /** Latest versions, a few of them. */
  versions: VersionSummary[]
  /** Text searched for, whose skills are marked. */
  search: string
  canWrite: boolean
  /** Loads the rendering of the master CV. */
  loadMaster: () => Promise<string | null>
}>()
const emit = defineEmits<{ step: [by: number]; close: []; create: [] }>()

const now = new Date()
const staleDays = useStaleDelay()
const name = computed(() => fullName(props.consultant))
const freshAt = computed(() =>
  freshestDate(props.consultant.cv_updated_at, props.consultant.cv_confirmed_at),
)
</script>

<template>
  <aside class="card peek" :aria-label="`Aperçu, ${name}`">
    <div class="peek__bar">
      <button
        type="button"
        class="btn btn--icon"
        aria-label="Consultant précédent"
        title="Consultant précédent"
        @click="emit('step', -1)"
      >
        <ChevronUp aria-hidden="true" :size="18" />
      </button>
      <button
        type="button"
        class="btn btn--icon"
        aria-label="Consultant suivant"
        title="Consultant suivant"
        @click="emit('step', 1)"
      >
        <ChevronDown aria-hidden="true" :size="18" />
      </button>
      <button
        type="button"
        class="btn btn--icon peek__close"
        aria-label="Fermer l’aperçu"
        title="Fermer l’aperçu"
        @click="emit('close')"
      >
        <X aria-hidden="true" :size="18" />
      </button>
    </div>
    <div class="peek__person">
      <PersonAvatar :name="name" size="large" />
      <div>
        <h2>{{ name }}</h2>
        <p v-if="consultant.job_title">{{ consultant.job_title }}</p>
      </div>
    </div>
    <p v-if="consultant.city" class="peek__line">
      <MapPin aria-hidden="true" :size="16" />
      {{ consultant.city }}
    </p>
    <p v-if="consultant.years_of_experience !== null" class="peek__line">
      <Award aria-hidden="true" :size="16" />
      {{ countOf(consultant.years_of_experience, 'an', 'ans') }} d’expérience
    </p>
    <SkillBadges
      v-if="consultant.skills.length"
      :skills="consultant.skills"
      :max="Infinity"
      :search="search"
    />
    <p class="peek__line">
      {{ freshnessText(consultant.cv_updated_at, consultant.cv_confirmed_at, now) }}
      <span v-if="isStale(freshAt, now, staleDays)" class="badge badge--warning"
        >À mettre à jour</span
      >
    </p>
    <div v-if="versions.length">
      <h3>Dernières versions</h3>
      <ul>
        <li v-for="version in versions" :key="version.id">
          <RouterLink :to="{ name: RouteName.Version, params: { id: version.id } }">{{
            version.name
          }}</RouterLink>
        </li>
      </ul>
    </div>
    <div class="peek__actions">
      <button v-if="canWrite" type="button" class="btn btn--primary" @click="emit('create')">
        <FilePlus aria-hidden="true" :size="16" />Créer une version
      </button>
      <RouterLink
        class="btn"
        :to="{ name: RouteName.ConsultantVersions, params: { id: consultant.id } }"
        ><ArrowUpRight aria-hidden="true" :size="16" />Ouvrir la fiche</RouterLink
      >
      <CvPreviewButton label="Voir le CV maître" :icon="Eye" title="CV maître" :load="loadMaster" />
    </div>
    <p class="hint peek__keys">Flèches haut et bas pour passer d’un consultant à l’autre.</p>
  </aside>
</template>

<style scoped lang="scss">
.peek {
  position: sticky;
  top: 1rem;
  display: grid;
  gap: 0.875rem;
  max-height: calc(100dvh - 2rem);
  margin: 0;
  overflow: auto;

  h2,
  h3,
  p,
  ul {
    margin: 0;
  }

  h2 {
    font-size: 1.125rem;
  }

  h3 {
    font-size: 0.875rem;
  }

  &__bar,
  &__person,
  &__line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  &__close {
    margin-left: auto;
  }

  &__person {
    flex-wrap: nowrap;
    gap: 0.875rem;
  }

  &__actions {
    display: grid;
    gap: 0.5rem;
  }

  ul {
    padding: 0;
    list-style: none;
  }

  li a {
    display: block;
    padding: 0.25rem 0;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  // On a phone, a sheet over the list, clear of the bottom bar.
  @media (width <= 56.25rem) {
    position: fixed;
    z-index: 4;
    inset: auto 0 calc(3.5rem + env(safe-area-inset-bottom));
    max-height: 70dvh;
    border-radius: 1rem 1rem 0 0;
    box-shadow: 0 -0.75rem 3.125rem rgb(6 25 75 / 35%);

    &__keys {
      display: none;
    }
  }
}
</style>
