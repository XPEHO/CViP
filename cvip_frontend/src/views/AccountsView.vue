<script setup lang="ts">
/** « Comptes » for HR and administrators: the accounts with their search, and their creation, changes, password reset and deactivation. */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { CircleOff, KeyRound, Pencil, Plus, RotateCcw, ShieldCheck, Undo2 } from '@lucide/vue'
import {
  ROLE_LABELS,
  createAccount,
  listAccounts,
  resetPassword,
  updateAccount,
} from '@/api/auth/auth.api'
import type {
  Account,
  AccountChanges,
  AccountWithPassword,
  NewAccount,
  UserRole,
} from '@/api/auth/auth.api'
import { getSettings } from '@/api/settings/settings.api'
import AccountDialog from '@/components/AccountDialog.vue'
import ActionMenu from '@/components/ActionMenu.vue'
import type { MenuAction } from '@/components/ActionMenu.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CopyButton from '@/components/CopyButton.vue'
import DataTable from '@/components/DataTable.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useAsked } from '@/composables/useAsked'
import { useToast } from '@/composables/useToast'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'
import { foldText } from '@/services/text'
import { accountName as nameOf } from '@/services/person'

const session = useSessionStore()
const toast = useToast()
const { status, pending, refusal, attempt } = useActionStatus()
/** Whether the signed-in user gives roles (administrator); HR creates consultant accounts only. */
const assignsRoles = computed(() => session.can('assignRoles'))

const accounts = shallowRef<Account[]>([])
const query = ref('')
const role = ref<UserRole | ''>('')
/** Account of the window, `null` for a new one; absent while it is closed. */
const editing = shallowRef<{ account: Account | null } | null>(null)
const resetting = shallowRef<Account | null>(null)
const disabling = shallowRef<Account | null>(null)
/** Temporary password to hand over, shown this once. */
const issued = shallowRef<AccountWithPassword | null>(null)
/** Days the data is kept after a deactivation, `null` when the settings do not answer. */
const retention = ref<number | null>(null)

/** Line under the name: e-mail and phone, without repeating an e-mail that serves as the name. */
const detailOf = (account: Account): string =>
  [nameOf(account) === account.email ? null : account.email, account.phone]
    .filter(Boolean)
    .join(', ')

const shown = computed(() => {
  const needle = foldText(query.value.trim())
  return accounts.value.filter(
    (account) =>
      (!role.value || account.roles.includes(role.value)) &&
      (!needle ||
        foldText(`${nameOf(account)} ${account.name ?? ''} ${account.email}`).includes(needle)),
  )
})

/** Whether the account is locked at this moment by failed logins. */
const locked = (account: Account): boolean =>
  !!account.locked_until && new Date(account.locked_until) > new Date()

/** Reloads the accounts. */
async function load(): Promise<void> {
  accounts.value = await listAccounts()
}

/** Runs a write then reloads the accounts; says `done`, or shows why it was refused. */
async function write(action: () => Promise<unknown>, done?: string): Promise<boolean> {
  if (pending.value) return false
  toast.dismiss()
  const written = await attempt(async () => {
    await action()
    await load()
  })
  if (written && done) toast.show(done)
  return written
}

/** Forgets the refusal of a previous window, then opens one. */
function open(show: () => void): void {
  status.value = null
  show()
}

/** Creates the account and shows its temporary password. */
async function create(account: NewAccount): Promise<void> {
  let credentials: AccountWithPassword | null = null
  await write(async () => {
    credentials = await createAccount(account)
  })
  // The password is shown even if the list could not be read again: it cannot be had twice.
  if (!credentials) return
  editing.value = null
  issued.value = credentials
}

/** Saves what was changed in the window. */
async function update(changes: AccountChanges): Promise<void> {
  const account = editing.value?.account
  if (!account) return
  if (Object.keys(changes).length === 0) {
    editing.value = null
    return
  }
  if (!(await write(() => updateAccount(account.id, changes), 'Enregistré'))) return
  editing.value = null
  // The menu shows one's own name and e-mail.
  if (account.id === session.user?.id) await session.refresh()
}

/** Gives the account confirmed a new temporary password. */
async function reset(): Promise<void> {
  const account = resetting.value
  if (!account) return
  let credentials: AccountWithPassword | null = null
  await write(async () => {
    credentials = await resetPassword(account.id)
  })
  if (!credentials) return
  resetting.value = null
  issued.value = credentials
}

/** Asks before disabling an account, saying how long its data is announced to be kept. */
async function askDisable(account: Account): Promise<void> {
  open(() => (disabling.value = account))
  retention.value = await getSettings().then(
    (settings) => settings.retention_days,
    () => null,
  )
}

/** Disables the account confirmed. */
async function disable(): Promise<void> {
  const account = disabling.value
  if (!account) return
  if (await write(() => updateAccount(account.id, { active: false }), 'Compte désactivé'))
    disabling.value = null
}

/** Actions of an account the signed-in user manages. */
function actionsOf(account: Account): MenuAction[] {
  const actions: MenuAction[] = [
    { label: 'Modifier', icon: Pencil, run: () => open(() => (editing.value = { account })) },
  ]
  // One's own password is changed from the account menu: a reset would end the session showing it.
  if (account.id === session.user?.id) return actions
  actions.push(
    {
      label: 'Réinitialiser le mot de passe',
      icon: KeyRound,
      run: () => open(() => (resetting.value = account)),
    },
    account.active
      ? { label: 'Désactiver', icon: CircleOff, danger: true, run: () => askDisable(account) }
      : {
          label: 'Réactiver',
          icon: RotateCcw,
          run: () => write(() => updateAccount(account.id, { active: true }), 'Compte réactivé'),
        },
  )
  return actions
}

onMounted(() => attempt(load))
useAsked(
  (what, target) => {
    if (what === 'nouveau') return open(() => (editing.value = { account: null }))
    const account = accounts.value.find(({ id }) => id === target)
    if (!account?.manageable) return
    if (what === 'ouvrir') open(() => (editing.value = { account }))
    // One's own password is changed from the account menu, as in the actions of the line.
    else if (what === 'reinitialiser' && account.id !== session.user?.id)
      open(() => (resetting.value = account))
  },
  // The list holds at least the account of who reads it.
  () => accounts.value.length > 0,
)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Comptes</h1>
        <p class="page-header__subtitle">{{ shown.length }} sur {{ accounts.length }}</p>
      </div>
      <div class="actions">
        <RouterLink class="btn" :to="{ name: RouteName.Rights }">
          <ShieldCheck aria-hidden="true" :size="16" />Rôles et droits
        </RouterLink>
        <button
          type="button"
          class="btn btn--primary"
          @click="open(() => (editing = { account: null }))"
        >
          <Plus aria-hidden="true" :size="16" />Nouveau compte
        </button>
      </div>
    </header>

    <output v-if="status && !editing && !resetting && !disabling" class="message message--error">
      {{ status.text }}
    </output>

    <div class="account-filters">
      <div class="account-filters__search">
        <label for="account-search" class="visually-hidden">Nom ou e-mail</label>
        <input
          id="account-search"
          v-model="query"
          type="search"
          autocomplete="off"
          placeholder="Nom ou e-mail"
        />
      </div>
      <div class="account-filters__role">
        <label for="account-role" class="visually-hidden">Rôle</label>
        <select id="account-role" v-model="role">
          <option value="">Tous les rôles</option>
          <option v-for="(label, value) in ROLE_LABELS" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </div>
    </div>

    <DataTable v-if="shown.length > 0" caption="Comptes">
      <template #head>
        <tr>
          <th scope="col">Personne</th>
          <th scope="col">Rôles</th>
          <th scope="col">État</th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </template>
      <tr v-for="account in shown" :key="account.id">
        <th scope="row" class="person">
          <button
            v-if="account.manageable"
            type="button"
            class="link-button"
            @click="open(() => (editing = { account }))"
          >
            {{ nameOf(account) }}
          </button>
          <b v-else>{{ nameOf(account) }}</b>
          <span class="entry-detail">
            {{ detailOf(account) }}
          </span>
        </th>
        <td>{{ account.roles.map((value) => ROLE_LABELS[value]).join(', ') }}</td>
        <td class="state">
          <span class="badge" :class="{ 'badge--success': account.active }">
            {{ account.active ? 'Actif' : 'Désactivé' }}
          </span>
          <span v-if="account.must_change_password" class="badge">Mot de passe provisoire</span>
          <span v-if="locked(account)" class="badge badge--warning">Verrouillé</span>
        </td>
        <td>
          <ActionMenu
            v-if="account.manageable"
            :label="`Actions sur ${nameOf(account)}`"
            :actions="actionsOf(account)"
          />
          <span v-else class="hint">Géré par un administrateur</span>
        </td>
      </tr>
    </DataTable>
    <p v-else class="card empty">Aucun compte ne correspond.</p>

    <AccountDialog
      :open="editing !== null"
      :account="editing?.account ?? null"
      :assigns-roles="assignsRoles"
      :own="editing?.account?.id === session.user?.id"
      :pending="pending"
      :error="refusal"
      @create="create"
      @update="update"
      @close="editing = null"
    />

    <ConfirmDialog
      :open="resetting !== null"
      title="Réinitialiser le mot de passe ?"
      confirm-label="Réinitialiser le mot de passe"
      :confirm-icon="KeyRound"
      :cancel-icon="Undo2"
      :pending="pending"
      :error="refusal"
      @confirm="reset"
      @cancel="resetting = null"
    >
      <p>
        Le mot de passe actuel de <b>{{ resetting ? nameOf(resetting) : '' }}</b> ne fonctionnera
        plus. Un mot de passe provisoire s’affichera, à transmettre.
      </p>
    </ConfirmDialog>

    <ConfirmDialog
      :open="disabling !== null"
      title="Désactiver ce compte ?"
      confirm-label="Désactiver"
      cancel-label="Garder actif"
      :confirm-icon="CircleOff"
      :cancel-icon="Undo2"
      :pending="pending"
      :error="refusal"
      @confirm="disable"
      @cancel="disabling = null"
    >
      <p>
        <b>{{ disabling ? nameOf(disabling) : '' }}</b> ne pourra plus se connecter. Les liens de
        partage de son CV seront coupés.
      </p>
      <p>
        Ses données sont gardées et le compte peut être réactivé, mais pas les liens.
        <template v-if="disabling?.consultant_id">
          Rien n’est effacé automatiquement.
          <template v-if="retention !== null">
            La durée de conservation annoncée est de {{ retention }} jours.
          </template>
        </template>
      </p>
    </ConfirmDialog>

    <ModalDialog :open="issued !== null" title="Mot de passe provisoire" persistent>
      <template v-if="issued">
        <p>
          Pour <b>{{ nameOf(issued) }}</b>. Il ne sera plus affiché : transmettez-le maintenant.
          Valable 72 h.
        </p>
        <p class="password">
          <code>{{ issued.temporary_password }}</code>
          <CopyButton :text="issued.temporary_password" label="Copier" :owner="nameOf(issued)" />
        </p>
      </template>
      <template #actions>
        <button type="button" class="btn btn--primary" data-autofocus @click="issued = null">
          J’ai transmis le mot de passe
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped lang="scss">
.account-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.625rem;
  margin-bottom: 1rem;

  &__search {
    flex: 1 1 15rem;
    max-width: 23.75rem;
  }

  &__role {
    width: 12rem;
  }

  input,
  select {
    width: 100%;
  }
}

tbody .person {
  // Kept readable on a phone, where the table scrolls sideways.
  min-width: 12rem;
  overflow-wrap: anywhere;
  color: var(--color-text);

  .link-button {
    color: var(--color-primary);
    font-size: 0.9375rem;
    text-align: left;
  }

  b {
    font-size: 0.9375rem;
  }
}

.state .badge {
  margin-right: 0.25rem;
}

.password {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;

  code {
    font-size: 1.125rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
}
</style>
