<script setup lang="ts">
/** Recipients of a share with their views, downloads and revocation button. */
import type { Share } from '@/api/cv/cv.api'

defineProps<{ share: Share; canEdit: boolean }>()
const emit = defineEmits<{ revoke: [recipientId: string] }>()

/** Date and time of the last view, or a dash. */
const lastView = (date: string | null) => (date ? new Date(date).toLocaleString('fr-FR') : '—')
</script>

<template>
  <!-- Scrollable on a phone: focusable so that keyboard users can scroll it. -->
  <section class="table-scroll" aria-label="Destinataires et consultations" tabindex="0">
    <table class="table share-recipients">
      <caption class="visually-hidden">
        Destinataires et consultations
      </caption>
      <thead>
        <tr>
          <th scope="col">Destinataire</th>
          <th scope="col">Consultations</th>
          <th scope="col">Téléchargements</th>
          <th scope="col">Dernière consultation</th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="recipient in share.recipients" :key="recipient.id">
          <td>
            <strong>{{ recipient.name }}</strong><br />
            <span class="hint">{{ recipient.email }}</span>
          </td>
          <td>{{ recipient.views }}</td>
          <td>{{ recipient.downloads }}</td>
          <td>{{ lastView(recipient.last_viewed_at) }}</td>
          <td>
            <span v-if="recipient.revoked_at" class="badge">Révoqué</span>
            <button
              v-else-if="canEdit && !share.revoked_at"
              type="button"
              class="btn btn--small btn--danger"
              :aria-label="`Révoquer le lien de ${recipient.name}`"
              @click="emit('revoke', recipient.id)"
            >
              Révoquer
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped lang="scss">
.table-scroll {
  margin-bottom: 1rem;
}
</style>
