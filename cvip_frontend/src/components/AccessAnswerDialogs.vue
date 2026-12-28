<script setup lang="ts">
/** Windows that answer an access request: giving it, or the question before refusing it. */
import { Undo2 } from '@lucide/vue'
import AccessAcceptDialog from '@/components/AccessAcceptDialog.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import type { AccessAnswers } from '@/composables/useAccessAnswers'

defineProps<{ answers: AccessAnswers }>()
</script>

<template>
  <AccessAcceptDialog
    :request="answers.accepted"
    :pending="answers.pending"
    :error="answers.error"
    @submit="answers.accept"
    @close="answers.close"
  />
  <ConfirmDialog
    :open="answers.refused !== null"
    title="Refuser cette demande ?"
    confirm-label="Refuser"
    cancel-label="Annuler"
    :cancel-icon="Undo2"
    :pending="answers.pending"
    :error="answers.error"
    @confirm="answers.refuse"
    @cancel="answers.close"
  >
    <p>
      <strong>{{ answers.refused?.name }}</strong> n’aura pas accès au CV. CViP n’envoie pas
      d’e-mail : prévenez cette personne si besoin.
    </p>
  </ConfirmDialog>
</template>
