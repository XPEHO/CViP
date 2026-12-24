<script setup lang="ts">
/** CVs shared for a client: who was shared, in which version, and until when the access lasts. */
import { RouterLink } from 'vue-router'
import type { ListedShare } from '@/api/shares/shares.api'
import { RouteName } from '@/router/route-name'
import { fullName } from '@/services/person'
import { shareState } from '@/services/share-state'
import { formatDay } from '@/utils/date'

defineProps<{ shares: ListedShare[] }>()

/** Whether a share can still be opened. */
const isOpen = (share: ListedShare): boolean => shareState(share, new Date()) === 'active'
</script>

<template>
  <ul v-if="shares.length" class="shares">
    <li v-for="share in shares" :key="share.id" class="item-box">
      <span class="who">
        <RouterLink
          class="name"
          :to="{ name: RouteName.ConsultantVersions, params: { id: share.consultant.id } }"
          >{{ fullName(share.consultant) }}</RouterLink
        >
        <span class="entry-detail">
          <RouterLink :to="{ name: RouteName.Version, params: { id: share.version.id } }">{{
            share.version.name
          }}</RouterLink>
        </span>
      </span>
      <span :class="['badge', { 'badge--success': isOpen(share) }]">
        {{ isOpen(share) ? `Jusqu’au ${formatDay(share.expires_at)}` : 'Terminé' }}
      </span>
    </li>
  </ul>
  <p v-else class="empty">Aucun CV partagé avec ce client.</p>
</template>

<style scoped lang="scss">
.shares {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.who {
  min-width: 0;
  overflow-wrap: anywhere;
}

.name {
  font-weight: 700;
}
</style>
