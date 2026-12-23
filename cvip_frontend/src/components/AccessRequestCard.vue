<script setup lang="ts">
/** Access request waiting for a decision: who asks, for which version, who shared it, and the two answers. */
import { computed } from 'vue'
import { UserCheck, UserPlus } from '@lucide/vue'
import type { AccessRequest } from '@/api/shares/shares.api'
import { fullName } from '@/services/person'
import { formatDay } from '@/utils/date'

const props = defineProps<{ request: AccessRequest }>()
const emit = defineEmits<{ accept: []; refuse: [] }>()

const origin = computed(() => {
  const { asked_from, shared_by } = props.request
  const from = `Demande faite depuis le lien de ${asked_from}`
  return shared_by ? `${from}, partagé par ${shared_by}.` : `${from}.`
})
</script>

<template>
  <li class="request">
    <span class="request__icon" aria-hidden="true"><UserPlus :size="20" /></span>
    <div class="request__text">
      <strong>{{ request.name }} demande un accès</strong>
      <p>
        {{ request.company }}, « {{ request.version.name }} » de {{ fullName(request.consultant) }},
        {{ formatDay(request.created_at) }}
      </p>
      <p class="hint">{{ origin }}</p>
    </div>
    <div class="actions">
      <button
        type="button"
        class="btn btn--primary"
        :aria-label="`Donner l’accès à ${request.name}`"
        @click="emit('accept')"
      >
        <UserCheck aria-hidden="true" :size="16" />Donner l’accès
      </button>
      <button
        type="button"
        class="btn"
        :aria-label="`Refuser la demande de ${request.name}`"
        @click="emit('refuse')"
      >
        Refuser
      </button>
    </div>
  </li>
</template>

<style scoped lang="scss">
.request {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 0.875rem;
  padding: 0.875rem 0;
  border-bottom: 1px solid var(--color-border-soft);

  &:last-child {
    padding-bottom: 0;
    border: 0;
  }

  &__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 0.625rem;
    background: var(--color-primary-soft);
    color: var(--color-primary-ink);
  }

  &__text {
    flex: 1 1 14rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
  }
}
</style>
