<script setup lang="ts">
/** Shares of a version: until when each one is open, its recipients with their views, and the buttons that cut their access. */
import { CircleMinus } from '@lucide/vue'
import type { Share, ShareRecipient } from '@/api/cv/cv.api'
import { shareState } from '@/services/share-state'
import { shareText, viewsText } from '@/services/share-text'

defineProps<{
  shares: Share[]
  /** Consultant and name of the version, above each share. */
  title: string
  /** Client of the version, `null` for none. */
  client: string | null
  /** Whether the user may cut an access. */
  canRevoke: boolean
}>()
const emit = defineEmits<{
  revokeRecipient: [recipient: ShareRecipient]
  revokeShare: [share: Share]
}>()

const now = new Date()

/** Whether the links of a share still open the CV. */
const isOpen = (share: Share): boolean => shareState(share, now) === 'active'
</script>

<template>
  <p v-if="shares.length === 0" class="hint">Cette version n’a jamais été partagée.</p>
  <section v-for="share in shares" :key="share.id" class="card share">
    <div>
      <h2>{{ title }}</h2>
      <p class="hint">
        <template v-if="client">{{ client }}. </template>{{ shareText(share, now) }}
      </p>
    </div>
    <div v-if="canRevoke && isOpen(share)">
      <button type="button" class="btn btn--danger" @click="emit('revokeShare', share)">
        <CircleMinus aria-hidden="true" :size="16" />Retirer tous les accès
      </button>
    </div>
    <ul class="share__recipients">
      <li v-for="recipient in share.recipients" :key="recipient.id" class="item-box">
        <div class="share__person">
          <strong>{{ recipient.name }}</strong>
          <span class="entry-detail">{{ recipient.email }}</span>
        </div>
        <div class="actions">
          <span>{{ recipient.revoked_at ? 'Accès retiré' : viewsText(recipient) }}</span>
          <button
            v-if="!recipient.revoked_at && canRevoke && isOpen(share)"
            type="button"
            class="btn btn--danger"
            :aria-label="`Retirer l’accès de ${recipient.name}`"
            @click="emit('revokeRecipient', recipient)"
          >
            <CircleMinus aria-hidden="true" :size="16" />Retirer l’accès
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
.share {
  display: grid;
  gap: 0.75rem;
  margin: 0;

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: 1.125rem;
  }

  &__recipients {
    display: grid;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.625rem;
    }
  }

  &__person {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}
</style>
