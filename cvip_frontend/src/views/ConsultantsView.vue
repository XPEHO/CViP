<script setup lang="ts">
/** List of the consultants for the commercial team, searchable by name or skill, with the freshness of each CV. */
import { computed, onMounted, ref } from 'vue'
import { listConsultants } from '@/api/cv/cv.api'
import type { ConsultantSummary } from '@/api/cv/cv.api'
import { RouterLink } from 'vue-router'
import DataTable from '@/components/DataTable.vue'
import SkillBadges from '@/components/SkillBadges.vue'
import { RouteName } from '@/router/route-name'
import { useActionStatus } from '@/composables/useActionStatus'
import { ageLabel, freshestDate, isStale } from '@/services/cv-freshness'

const q = ref('')
const consultants = ref<ConsultantSummary[]>([])
const { status, attempt } = useActionStatus()
const onlyStale = ref(false)
const now = new Date()

/** Date from which the freshness of a consultant's CV counts. */
const freshAt = (consultant: ConsultantSummary) =>
  freshestDate(consultant.cv_updated_at, consultant.cv_confirmed_at)
const stale = computed(() => consultants.value.filter((c) => isStale(freshAt(c), now)))
const shown = computed(() => (onlyStale.value ? stale.value : consultants.value))

/** Two-letter initials of a consultant, shown in the avatar. */
function initials(consultant: ConsultantSummary): string {
  return `${consultant.first_name.charAt(0)}${consultant.last_name.charAt(0)}`.toUpperCase()
}

/** Tooltip of the freshness badge: what happened last to the CV, and when. */
function freshnessTitle(consultant: ConsultantSummary): string {
  const date = freshAt(consultant)
  const label = date === consultant.cv_updated_at ? 'Mis à jour le' : 'Confirmé à jour le'
  return `${label} ${new Date(date).toLocaleDateString('fr-FR')}`
}

/** Loads the consultants matching the search. */
async function search(): Promise<void> {
  await attempt(async () => {
    consultants.value = await listConsultants(q.value.trim())
  })
}

onMounted(search)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Commerce</p>
        <h1>Consultants</h1>
        <p class="page-header__subtitle">{{ consultants.length }} consultants</p>
      </div>
      <button class="btn" type="button" :aria-pressed="onlyStale" @click="onlyStale = !onlyStale">
        Afficher les CV non à jour ({{ stale.length }})
      </button>
    </header>
    <form class="card actions" role="search" @submit.prevent="search">
      <label for="q" class="visually-hidden">Rechercher par nom ou compétence</label>
      <input id="q" v-model="q" class="search" type="search" placeholder="Nom ou compétence" />
      <button class="btn btn--primary" type="submit">Rechercher</button>
    </form>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <DataTable caption="Consultants actifs">
      <template #head>
        <tr>
          <th scope="col">Consultant</th>
          <th scope="col">Intitulé</th>
          <th scope="col">Compétences</th>
          <th scope="col">CV à jour</th>
          <th scope="col" class="versions-cell">
            <span class="visually-hidden">Actions</span>
          </th>
        </tr>
      </template>
      <tr v-for="consultant in shown" :key="consultant.id">
        <td class="person">
          <span class="avatar" aria-hidden="true">{{ initials(consultant) }}</span>
          <RouterLink :to="{ name: RouteName.ConsultantVersions, params: { id: consultant.id } }">
            {{ consultant.first_name }} {{ consultant.last_name }}
          </RouterLink>
        </td>
        <td>{{ consultant.job_title ?? '—' }}</td>
        <td><SkillBadges :skills="consultant.skills" /></td>
        <td>
          <span
            class="badge"
            :class="isStale(freshAt(consultant), now) ? 'badge--warning' : 'badge--success'"
            :title="freshnessTitle(consultant)"
          >
            {{ ageLabel(freshAt(consultant), now) }}
          </span>
        </td>
        <td class="versions-cell">
          <RouterLink
            class="btn btn--small"
            :to="{ name: RouteName.ConsultantVersions, params: { id: consultant.id } }"
            :aria-label="`Versions de ${consultant.first_name} ${consultant.last_name}`"
          >
            Versions
          </RouterLink>
        </td>
      </tr>
      <tr v-if="shown.length === 0">
        <td colspan="5">Aucun consultant trouvé.</td>
      </tr>
    </DataTable>
  </section>
</template>

<style scoped lang="scss">
.search {
  flex: 1 1 20rem;
}

.person {
  font-weight: 700;

  @media (width > 48rem) {
    white-space: nowrap;
  }

  a {
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
}

.avatar {
  display: inline-flex;
  margin-right: 0.625rem;
  vertical-align: middle;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 50%;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: 0.75rem;
  font-weight: 800;
}

// On a phone the name link already opens the versions: dropping this duplicate column leaves the
// skills enough room without scrolling sideways.
.versions-cell {
  @media (width <= 48rem) {
    display: none;
  }
}
</style>
