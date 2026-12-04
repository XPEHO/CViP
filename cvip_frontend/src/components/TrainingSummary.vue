<script setup lang="ts">
/** Read-only summary of the degrees and certifications on the "My CV" page, with the way to their own screen. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { CvContent } from '@/api/cv/cv.api'
import { RouteName } from '@/router/route-name'
import { isExpired } from '@/services/certification'
import { trainingRows } from '@/services/training'

const props = defineProps<{
  content: Pick<CvContent, 'education' | 'certifications'>
  /** Date the expiry is judged on, `YYYY-MM-DD`. */
  today: string
}>()

const rows = computed(() => trainingRows(props.content))
</script>

<template>
  <section class="card" aria-labelledby="training-summary-title">
    <div class="heading">
      <h2 id="training-summary-title">Études & formations</h2>
      <RouterLink class="btn btn--small" :to="{ name: RouteName.MyTraining }">
        Gérer les formations et certifications
      </RouterLink>
    </div>
    <ul v-if="rows.length" class="entries">
      <li v-for="row in rows" :key="`${row.ref.kind}-${row.ref.index}`">
        <div>
          <strong>{{ row.title }}</strong>
          <span class="entry-detail">{{ row.subtitle }}</span>
        </div>
        <div class="when">
          <span v-if="isExpired(row.expiresOn, today)" class="badge badge--warning">Expirée</span>
          {{ row.obtained ?? '' }}
        </div>
      </li>
    </ul>
    <p v-else class="hint">Aucun diplôme ni aucune certification pour l’instant.</p>
  </section>
</template>

<style scoped lang="scss">
.heading {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;

  h2 {
    margin: 0;
    font-size: 1.125rem;
  }
}

.entries {
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    gap: 1rem;
    justify-content: space-between;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--color-border-soft);

    &:last-child {
      border-bottom: 0;
    }
  }
}

.when {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  color: var(--color-muted);
  font-size: 0.875rem;
  white-space: nowrap;
}
</style>
