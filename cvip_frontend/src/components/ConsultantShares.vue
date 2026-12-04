<script setup lang="ts">
/** Shares of a consultant's CV, read only: for each version sent, its shares, recipients and views. */
import type { Share, VersionSummary } from '@/api/cv/cv.api'
import { SHARE_STATE_LABELS, shareState } from '@/services/share-state'
import ShareRecipientsTable from './ShareRecipientsTable.vue'

defineProps<{
  /** Versions that have at least one share, each with its shares. */
  versions: { version: VersionSummary; shares: Share[] }[]
}>()

const now = new Date()

/** Date in French. */
const day = (date: string) => new Date(date).toLocaleDateString('fr-FR')
</script>

<template>
  <section class="card shares" aria-labelledby="shares-title">
    <h2 id="shares-title">À qui mon CV a été partagé</h2>
    <p v-if="versions.length === 0" class="hint">Votre CV n'a encore été partagé avec personne.</p>
    <template v-for="{ version, shares } in versions" :key="version.id">
      <h3>{{ version.name }}</h3>
      <template v-for="share in shares" :key="share.id">
        <p class="shares__head">
          <span class="badge" :class="{ 'badge--success': shareState(share, now) === 'active' }">
            {{ SHARE_STATE_LABELS[shareState(share, now)] }}
          </span>
          Partagé le {{ day(share.created_at) }}, expire le {{ day(share.expires_at) }}
        </p>
        <ShareRecipientsTable :share="share" :can-edit="false" />
      </template>
    </template>
  </section>
</template>

<style scoped lang="scss">
.shares {
  margin-top: 1rem;

  h3 {
    margin: 1rem 0 0.25rem;
    font-size: 1rem;
  }

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0.5rem 0;
  }
}
</style>
