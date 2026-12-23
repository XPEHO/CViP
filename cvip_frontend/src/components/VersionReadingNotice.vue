<script setup lang="ts">
/** Why a version is only read: its consultant is deactivated, it was sent or archived, or the user does not write versions. */
import type { VersionStatus } from '@/api/cv/cv.api'

defineProps<{
  status: VersionStatus
  consultantInactive: boolean
  /** Whether the user writes versions. */
  canEdit: boolean
}>()
</script>

<template>
  <p v-if="consultantInactive" class="alert">
    <strong>Consultant désactivé</strong> : cette version reste lisible, mais elle ne se modifie, ne
    se duplique ni ne se partage plus, et ses liens sont coupés.
    <template v-if="canEdit"
      >Les RH ou un administrateur peuvent rouvrir ces actions en réactivant son compte ; les liens
      coupés le restent.</template
    >
  </p>
  <p v-else-if="status === 'archived'">Version archivée : plus personne n’y a accès.</p>
  <p v-else-if="status === 'sent'">
    Le client voit ce CV tel quel.
    <template v-if="canEdit">Pour le changer, dupliquez la version.</template>
  </p>
  <p v-else>Vous pouvez lire cette version, pas la modifier.</p>
</template>
