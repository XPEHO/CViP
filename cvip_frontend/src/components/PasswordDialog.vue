<script setup lang="ts">
/** Window that changes the own password; after a temporary password it cannot be left, only logged out of. */
import { computed, watch } from 'vue'
import { Circle, CircleCheck, KeyRound, LogOut, Undo2 } from '@lucide/vue'
import ModalDialog from '@/components/ModalDialog.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useDialogForm } from '@/composables/useDialogForm'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{
  open: boolean
  /** Whether the password is a temporary one, which must be replaced before anything else. */
  required: boolean
}>()
const emit = defineEmits<{ close: []; changed: []; logout: [] }>()

const session = useSessionStore()
const toast = useToast()
const { status, pending, attempt } = useActionStatus()
const form = useDialogForm(
  () => props.open,
  () => ({ current: '', next: '' }),
)
// A refusal of the previous opening is not shown again.
watch(
  () => props.open,
  (open) => {
    if (open) status.value = null
  },
)

/** Whether the new password follows the rule of the server: 12 characters and three kinds of them. */
const strong = computed(
  () =>
    form.next.length >= 12 &&
    [/\p{Ll}/u, /\p{Lu}/u, /\p{Nd}/u, /[^\p{L}\p{Nd}]/u].filter((kind) => kind.test(form.next))
      .length >= 3,
)

/** Changes the password. */
async function submit(): Promise<void> {
  if (pending.value) return
  const done = await attempt(() => session.changePassword(form.current, form.next))
  if (!done) return
  toast.show('Mot de passe changé')
  emit('changed')
}
</script>

<template>
  <ModalDialog
    :open="open"
    title="Changer le mot de passe"
    :persistent="required"
    @close="emit('close')"
  >
    <p v-if="required" class="alert">
      <strong>Première connexion :</strong> choisissez votre mot de passe pour remplacer le mot de
      passe provisoire.
    </p>
    <form v-if="open" id="password-form" @submit.prevent="submit">
      <div class="field">
        <label for="password-current">Mot de passe actuel</label>
        <input
          id="password-current"
          v-model="form.current"
          type="password"
          autocomplete="current-password"
          required
          :aria-invalid="status?.code === 'INVALID_CURRENT_PASSWORD' || undefined"
          :aria-describedby="status ? 'password-error' : undefined"
        />
      </div>
      <div class="field">
        <label for="password-next">Nouveau mot de passe</label>
        <input
          id="password-next"
          v-model="form.next"
          type="password"
          autocomplete="new-password"
          required
          :aria-invalid="status?.code === 'WEAK_PASSWORD' || undefined"
          aria-describedby="password-policy"
        />
        <span id="password-policy" class="hint policy" :class="{ 'policy--met': strong }">
          <component :is="strong ? CircleCheck : Circle" aria-hidden="true" :size="14" />
          <span>
            Au moins 12 caractères, avec trois types parmi minuscules, majuscules, chiffres et
            symboles
          </span>
        </span>
      </div>
      <p v-if="status" id="password-error" class="message message--error" role="alert">
        {{ status.text }}
      </p>
    </form>
    <template #actions>
      <button v-if="required" type="button" class="btn" @click="emit('logout')">
        <LogOut aria-hidden="true" :size="16" />Se déconnecter
      </button>
      <button v-else type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button type="submit" form="password-form" class="btn btn--primary" :disabled="pending">
        <KeyRound aria-hidden="true" :size="16" />Changer le mot de passe
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.policy {
  display: flex;
  align-items: flex-start;
  gap: 0.375rem;

  svg {
    flex: none;
    margin-top: 0.125rem;
  }

  &--met {
    color: var(--color-success);
  }
}
</style>
