<script setup lang="ts">
/** Windows of the actions on a share: extend it, add recipients, cut one access or all of them, and pass the links on. */
import { computed } from 'vue'
import { CircleMinus } from '@lucide/vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import IssuedLinksDialog from '@/components/IssuedLinksDialog.vue'
import ShareAddDialog from '@/components/ShareAddDialog.vue'
import ShareExtendDialog from '@/components/ShareExtendDialog.vue'
import type { ShareActions, ShareTarget } from '@/composables/useShareActions'
import { openRecipients } from '@/services/share-text'

const props = defineProps<{ actions: ShareActions }>()

const dialog = computed(() => props.actions.dialog)
const target = computed<ShareTarget | null>(() =>
  dialog.value && 'target' in dialog.value ? dialog.value.target : null,
)
const recipient = computed(() =>
  dialog.value?.name === 'revoke-recipient' ? dialog.value.recipient : null,
)
const subject = computed(() => {
  if (!target.value) return ''
  const { version, client } = target.value
  return client ? `« ${version} », ${client}` : `« ${version} »`
})
/** Number of links that cutting the whole share closes. */
const links = computed(() =>
  target.value ? openRecipients([target.value.share], new Date()).length : 0,
)
const error = computed(() => props.actions.status?.text ?? null)
</script>

<template>
  <ShareExtendDialog
    :open="dialog?.name === 'extend'"
    :subject="subject"
    :expires-at="target?.share.expires_at ?? ''"
    :pending="actions.pending"
    :error="error"
    @submit="target && actions.extend(target, $event)"
    @close="actions.close"
  />
  <ShareAddDialog
    :open="dialog?.name === 'add'"
    :subject="subject"
    :pending="actions.pending"
    :error="error"
    @submit="target && actions.add(target, $event)"
    @close="actions.close"
  />
  <ConfirmDialog
    :open="recipient !== null"
    title="Retirer cet accès ?"
    confirm-label="Retirer l’accès"
    :confirm-icon="CircleMinus"
    cancel-label="Garder l’accès"
    :pending="actions.pending"
    :error="error"
    @confirm="recipient && actions.cutRecipient(recipient)"
    @cancel="actions.close"
  >
    <p>
      <strong>{{ recipient?.name }}</strong> ne pourra plus ouvrir « {{ target?.version }} ». Les
      autres destinataires gardent leur accès. Une demande d’accès en attente faite depuis son lien
      sera refusée.
    </p>
  </ConfirmDialog>
  <ConfirmDialog
    :open="dialog?.name === 'revoke-share'"
    title="Retirer tous les accès ?"
    confirm-label="Retirer tous les accès"
    :confirm-icon="CircleMinus"
    :pending="actions.pending"
    :error="error"
    @confirm="target && actions.cutShare(target)"
    @cancel="actions.close"
  >
    <p>
      <strong>{{ links > 1 ? `Les ${links} liens` : 'Le lien' }}</strong> de «
      {{ target?.version }} »
      <template v-if="target?.client">pour {{ target.client }}</template>
      {{ links > 1 ? 'cesseront' : 'cessera' }} de fonctionner. C’est définitif : il faudra partager
      à nouveau. Les demandes d’accès en attente seront refusées.
    </p>
  </ConfirmDialog>
  <IssuedLinksDialog
    :open="dialog?.name === 'links'"
    :links="actions.issued"
    @done="actions.forget"
    @close="actions.close"
  />
</template>
