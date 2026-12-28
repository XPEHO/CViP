<script setup lang="ts">
/** Window that creates an account or changes one: names, e-mail, roles for an administrator, and what the CVs show of a commercial. */
import { computed } from 'vue'
import { Save, Undo2 } from '@lucide/vue'
import { ROLE_LABELS } from '@/api/auth/auth.api'
import type { Account, AccountChanges, NewAccount, UserRole } from '@/api/auth/auth.api'
import ModalDialog from '@/components/ModalDialog.vue'
import { useDialogForm } from '@/composables/useDialogForm'

const props = defineProps<{
  open: boolean
  /** Account changed, `null` to create one. */
  account: Account | null
  /** Whether the signed-in user gives roles; without it, the account created is a consultant's. */
  assignsRoles: boolean
  /** Whether this is the account of the signed-in user, who keeps their own roles. */
  own: boolean
  pending: boolean
  error: string | null
}>()
const emit = defineEmits<{
  create: [account: NewAccount]
  update: [changes: AccountChanges]
  close: []
}>()

const ROLES = Object.keys(ROLE_LABELS) as UserRole[]

/** Values of the fields as the window opens. */
const initial = () => ({
  first_name: props.account?.first_name ?? '',
  last_name: props.account?.last_name ?? '',
  email: props.account?.email ?? '',
  roles: [...(props.account?.roles ?? (['consultant'] as UserRole[]))],
  name: props.account?.name ?? '',
  phone: props.account?.phone ?? '',
})
const form = useDialogForm(() => props.open, initial)

const consultant = computed(() => form.roles.includes('consultant'))
/** Name the CVs show when no other is given. */
const fullName = computed(() => `${form.first_name} ${form.last_name}`.trim())

/** Fields as they are sent. */
const typed = () => ({
  first_name: form.first_name.trim(),
  last_name: form.last_name.trim(),
  email: form.email.trim(),
  name: form.name.trim(),
  phone: form.phone.trim(),
})

/** Account to create from the fields; only an administrator gives roles and what the CVs show. */
function newAccount(): NewAccount {
  const { first_name, last_name, email, name, phone } = typed()
  const names = consultant.value ? { first_name, last_name } : {}
  if (!props.assignsRoles) return { email, roles: ['consultant'], ...names }
  return {
    email,
    roles: form.roles,
    ...names,
    ...(name ? { name } : {}),
    ...(phone ? { phone } : {}),
  }
}

/** Only what was changed in an account, so that a colleague's change of another field stays. */
function changesOf(account: Account): AccountChanges {
  const { first_name, last_name, email, name, phone } = typed()
  const before = initial()
  const changes: AccountChanges = {}
  if (email !== before.email) changes.email = email
  if (consultant.value) {
    if (first_name !== before.first_name) changes.first_name = first_name
    if (last_name !== before.last_name) changes.last_name = last_name
  }
  if (name !== before.name) changes.name = name || null
  if (phone !== before.phone) changes.phone = phone || null
  const sameRoles =
    form.roles.length === before.roles.length &&
    form.roles.every((role) => before.roles.includes(role))
  if (sameRoles) return changes
  changes.roles = form.roles
  // A consultant record is created from both names.
  if (consultant.value && !account.consultant_id) Object.assign(changes, { first_name, last_name })
  return changes
}

/** Sends the account to create, or the changes of the one edited. */
function submit(): void {
  if (props.account) emit('update', changesOf(props.account))
  else emit('create', newAccount())
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="account ? 'Modifier le compte' : 'Nouveau compte'"
    @close="emit('close')"
  >
    <p v-if="error" class="message message--error" role="alert">{{ error }}</p>
    <form v-if="open" id="account-form" @submit.prevent="submit">
      <div v-if="consultant" class="pair">
        <div class="field">
          <label for="account-first-name">Prénom</label>
          <input
            id="account-first-name"
            v-model="form.first_name"
            type="text"
            required
            autocomplete="off"
          />
        </div>
        <div class="field">
          <label for="account-last-name">Nom</label>
          <input
            id="account-last-name"
            v-model="form.last_name"
            type="text"
            required
            autocomplete="off"
          />
        </div>
      </div>
      <div class="field">
        <label for="account-email">E-mail</label>
        <input
          id="account-email"
          v-model="form.email"
          type="email"
          required
          autocomplete="off"
          :aria-describedby="account ? 'account-email-hint' : undefined"
        />
        <span v-if="account" id="account-email-hint" class="hint">
          C’est l’identifiant de connexion.
        </span>
      </div>
      <fieldset v-if="assignsRoles && !own" class="roles">
        <legend>Rôles, un au moins</legend>
        <label v-for="role in ROLES" :key="role" class="check">
          <input
            v-model="form.roles"
            type="checkbox"
            :value="role"
            :disabled="role === 'consultant' && !!account?.consultant_id"
            :aria-describedby="
              role === 'consultant' && account?.consultant_id
                ? 'account-consultant-hint'
                : undefined
            "
          />
          {{ ROLE_LABELS[role] }}
        </label>
        <p v-if="account?.consultant_id" id="account-consultant-hint" class="hint">
          « Consultant » reste coché, car ce compte a un CV. Pour un départ, désactivez le compte.
        </p>
      </fieldset>
      <p v-else-if="!account">
        <b>Rôle :</b> Consultant. Un administrateur peut en donner d’autres.
      </p>
      <div v-if="assignsRoles" class="pair">
        <div class="field">
          <label for="account-name">Nom affiché (facultatif)</label>
          <input
            id="account-name"
            v-model="form.name"
            type="text"
            autocomplete="off"
            :placeholder="fullName"
          />
        </div>
        <div class="field">
          <label for="account-phone">Téléphone (facultatif)</label>
          <input id="account-phone" v-model="form.phone" type="tel" autocomplete="off" />
        </div>
      </div>
      <p v-if="form.roles.includes('commercial')" class="hint">
        Le nom affiché, l’e-mail et le téléphone figurent sur les CV que cette personne partage.
      </p>
      <p v-if="!account" class="hint">
        Un mot de passe provisoire s’affiche ensuite. La personne le change à sa première connexion.
      </p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="emit('close')">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
      <button
        type="submit"
        form="account-form"
        class="btn btn--primary"
        :disabled="pending || form.roles.length === 0"
      >
        <Save aria-hidden="true" :size="16" />{{ account ? 'Enregistrer' : 'Créer le compte' }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0 0.75rem;
}

.roles {
  display: flex;
  flex-wrap: wrap;
  gap: 0.125rem 1.25rem;
  margin: 0 0 1rem;
  padding: 0;
  border: 0;

  .hint {
    flex-basis: 100%;
    margin: 0;
  }

  legend {
    padding: 0;
    font-size: 0.875rem;
    font-weight: 700;
  }
}
</style>
