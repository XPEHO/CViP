<script setup lang="ts">
/** Reminder of the links created but not passed on yet, whose passwords are kept only as long as the page. */
import { Eye } from '@lucide/vue'
import ActionNotice from '@/components/ActionNotice.vue'
import type { ShareActions } from '@/composables/useShareActions'

defineProps<{ actions: ShareActions }>()
</script>

<template>
  <ActionNotice
    v-if="actions.issued.length"
    action-label="Revoir les liens"
    :icon="Eye"
    @act="actions.open({ name: 'links' })"
  >
    <strong>Liens à transmettre.</strong> Leurs mots de passe seront oubliés.
  </ActionNotice>
</template>
