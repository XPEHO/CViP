<script setup lang="ts">
/** One share: until when it is open, its recipients with their views, and the buttons that extend it, add someone or cut an access. */
import { computed } from 'vue'
import { CalendarPlus, CircleMinus, UserPlus } from '@lucide/vue'
import type { Share } from '@/api/shares/shares.api'
import type { ShareActions } from '@/composables/useShareActions'
import { shareState } from '@/services/share-state'
import { shareText, viewsText } from '@/services/share-text'

const props = defineProps<{
  share: Share
  /** Name of the version. */
  version: string
  /** Client of the version, `null` for none; written on the card when it stands alone. */
  client: string | null
  /** Windows the buttons open; without them the share is only read. */
  actions?: ShareActions
}>()
defineSlots<{
  /** Heading of the share, when it stands alone in a card. */
  title?: () => unknown
}>()

const now = new Date()
/** Share as the windows name it. */
const target = computed(() => ({
  share: props.share,
  version: props.version,
  client: props.client,
}))
/** Actions of the share while it is open, `undefined` when nothing can be done on it. */
const usable = computed(() =>
  shareState(props.share, now) === 'active' ? props.actions : undefined,
)
</script>

<template>
  <section :class="['share', { card: $slots.title }]">
    <div class="share__head">
      <div>
        <h2 v-if="$slots.title"><slot name="title" /></h2>
        <p class="hint">
          <template v-if="$slots.title && client">{{ client }}. </template
          >{{ shareText(share, now) }}
        </p>
      </div>
      <div v-if="usable" class="actions">
        <button type="button" class="btn" @click="usable.open({ name: 'extend', target })">
          <CalendarPlus aria-hidden="true" :size="16" />Prolonger
        </button>
        <button type="button" class="btn" @click="usable.open({ name: 'add', target })">
          <UserPlus aria-hidden="true" :size="16" />Ajouter un destinataire
        </button>
        <button
          type="button"
          class="btn btn--danger"
          @click="usable.open({ name: 'revoke-share', target })"
        >
          <CircleMinus aria-hidden="true" :size="16" />Retirer tous les accès
        </button>
      </div>
    </div>
    <ul class="share__recipients" aria-label="Destinataires">
      <li v-for="recipient in share.recipients" :key="recipient.id" class="item-box">
        <div class="share__person">
          <strong>{{ recipient.name }}</strong>
          <span class="entry-detail">{{ recipient.email }}</span>
        </div>
        <div class="actions">
          <span>{{ recipient.revoked_at ? 'Accès retiré' : viewsText(recipient) }}</span>
          <button
            v-if="!recipient.revoked_at && usable"
            type="button"
            class="btn btn--danger"
            :aria-label="`Retirer l’accès de ${recipient.name}`"
            @click="usable.open({ name: 'revoke-recipient', target, recipient })"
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

  &.card {
    margin: 0;
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: 1.125rem;
  }

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.625rem;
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
