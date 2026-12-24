<script setup lang="ts">
/** Account management for HR and administrators: creation with a temporary password, reset, deactivation, roles, and the name and phone shown on the CVs a commercial sends. */
import { KeyRound, ShieldCheck, Contact, Save, Undo2, UserPlus } from '@lucide/vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  ROLE_LABELS,
  createAccount,
  listAccounts,
  resetPassword,
  setAccountActive,
  updateAccountContact,
  updateAccountRoles,
} from '@/api/auth/auth.api'
import type { Account, AccountWithPassword, NewAccount, UserRole } from '@/api/auth/auth.api'
import { useActionStatus } from '@/composables/useActionStatus'
import { useSessionStore } from '@/stores/session'
import DataTable from '@/components/DataTable.vue'

const session = useSessionStore()
const { status, attempt, fail } = useActionStatus()
/** Whether the signed-in user gives roles (administrator); HR creates consultant accounts only. */
const assignsRoles = computed(() => session.can('assignRoles'))
const ROLES = Object.keys(ROLE_LABELS) as UserRole[]

/** Account whose roles are being edited, and the button that opened the editor (the focus goes back to it). */
const editing = ref<{
  account: Account
  roles: UserRole[]
  first_name: string
  last_name: string
  opener: HTMLElement | null
} | null>(null)

/** Account whose name and phone are being edited, and the button that opened the editor. */
const contactEditing = ref<{
  account: Account
  name: string
  phone: string
  opener: HTMLElement | null
} | null>(null)
const contactTitle = ref<HTMLElement | null>(null)

/** Empty creation form, keeping the roles last chosen. */
const emptyForm = (roles: UserRole[]): NewAccount => ({
  email: '',
  roles,
  first_name: '',
  last_name: '',
  name: '',
  phone: '',
})

const accounts = ref<Account[]>([])
const form = ref<NewAccount>(emptyForm(['consultant']))
const issued = ref<AccountWithPassword | null>(null)
const issuedBlock = ref<HTMLElement | null>(null)
const editTitle = ref<HTMLElement | null>(null)

/** Reloads the accounts. */
async function load(): Promise<void> {
  accounts.value = await listAccounts()
}

/** Shows a temporary password once and moves the focus to it, so that it is read out. */
async function show(credentials: AccountWithPassword): Promise<void> {
  issued.value = credentials
  await nextTick()
  issuedBlock.value?.focus()
}

/** Creates the account and shows its temporary password once. */
async function create(): Promise<void> {
  const roles: UserRole[] = assignsRoles.value ? form.value.roles : ['consultant']
  if (roles.length === 0) {
    fail('Choisissez au moins un rôle.')
    return
  }
  await attempt(async () => {
    const { first_name: firstName, last_name: lastName, email, name, phone } = form.value
    const contact = {
      ...(assignsRoles.value && name?.trim() ? { name: name.trim() } : {}),
      ...(assignsRoles.value && phone?.trim() ? { phone: phone.trim() } : {}),
    }
    const credentials = await createAccount(
      roles.includes('consultant')
        ? { email, roles, first_name: firstName, last_name: lastName, ...contact }
        : { email, roles, ...contact },
    )
    form.value = emptyForm(roles)
    await load()
    await show(credentials)
  })
}

/** Opens the role editor on an account and moves the focus to it. */
async function edit(account: Account, event: Event): Promise<void> {
  editing.value = {
    account,
    roles: [...account.roles],
    first_name: '',
    last_name: '',
    opener: event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
  }
  await nextTick()
  editTitle.value?.focus()
}

/** Closes the role editor and gives the focus back to the button that opened it. */
function closeEditor(): void {
  const opener = editing.value?.opener
  editing.value = null
  opener?.focus()
}

/** Saves the roles of the edited account. */
async function saveRoles(): Promise<void> {
  const current = editing.value
  if (!current) return
  if (current.roles.length === 0) {
    fail('Choisissez au moins un rôle.')
    return
  }
  const needsNames = current.roles.includes('consultant') && !current.account.consultant_id
  const saved = await attempt(async () => {
    await updateAccountRoles(
      current.account.id,
      current.roles,
      needsNames ? { first_name: current.first_name, last_name: current.last_name } : {},
    )
    await load()
  }, 'Rôles mis à jour.')
  if (saved) closeEditor()
}

/** Opens the name and phone editor on an account and moves the focus to it. */
async function editContact(account: Account, event: Event): Promise<void> {
  contactEditing.value = {
    account,
    name: account.name ?? '',
    phone: account.phone ?? '',
    opener: event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
  }
  await nextTick()
  contactTitle.value?.focus()
}

/** Closes the name and phone editor and gives the focus back to the button that opened it. */
function closeContactEditor(): void {
  const opener = contactEditing.value?.opener
  contactEditing.value = null
  opener?.focus()
}

/** Saves the name and phone of the edited account. */
async function saveContact(): Promise<void> {
  const current = contactEditing.value
  if (!current) return
  const saved = await attempt(async () => {
    await updateAccountContact(current.account.id, {
      name: current.name.trim() || null,
      phone: current.phone.trim() || null,
    })
    await load()
  }, 'Coordonnées mises à jour.')
  if (saved) closeContactEditor()
}

/** Gives a new temporary password to an account. */
async function reset(account: Account): Promise<void> {
  await attempt(async () => {
    const credentials = await resetPassword(account.id)
    await load()
    await show(credentials)
  })
}

/** Enables or disables an account. */
async function toggle(account: Account): Promise<void> {
  await attempt(
    async () => {
      await setAccountActive(account.id, !account.active)
      await load()
    },
    account.active ? 'Compte désactivé.' : 'Compte réactivé.',
  )
}

onMounted(() => attempt(load))
</script>

<template>
  <section class="page accounts">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Administration</p>
        <h1>Comptes &amp; rôles</h1>
        <p class="page-header__subtitle">
          Création, désactivation et rôles des utilisateurs internes.
        </p>
      </div>
    </header>

    <section
      v-if="issued"
      ref="issuedBlock"
      class="card issued"
      aria-label="Mot de passe provisoire"
      tabindex="-1"
    >
      <p>
        Mot de passe provisoire de <strong>{{ issued.email }}</strong> :
        <code>{{ issued.temporary_password }}</code>
      </p>
      <p class="hint">
        À transmettre vous-même à la personne (il ne sera plus affiché). Valable 72 h, à changer à
        la première connexion.
      </p>
    </section>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <DataTable caption="Comptes">
      <template #head>
        <tr>
          <th scope="col">Utilisateur</th>
          <th scope="col">Rôles</th>
          <th scope="col">Statut</th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </template>
      <tr v-for="account in accounts" :key="account.id">
        <td class="email">
          {{ account.email }}
          <span v-if="account.name || account.phone" class="contact">
            {{ [account.name, account.phone].filter(Boolean).join(' · ') }}
          </span>
        </td>
        <td>{{ account.roles.map((role) => ROLE_LABELS[role]).join(', ') }}</td>
        <td>
          <span class="badge" :class="{ 'badge--success': account.active }">
            {{ account.active ? 'Actif' : 'Désactivé' }}
          </span>
          <span v-if="account.must_change_password" class="badge">Mot de passe provisoire</span>
          <span
            v-if="account.locked_until && new Date(account.locked_until) > new Date()"
            class="badge badge--warning"
          >
            Verrouillé
          </span>
        </td>
        <td class="row-actions">
          <button
            v-if="account.manageable"
            type="button"
            class="btn btn--small"
            :aria-label="`Réinitialiser le mot de passe de ${account.email}`"
            @click="reset(account)"
          >
            <KeyRound aria-hidden="true" :size="16" />Réinitialiser le mot de passe
          </button>
          <button
            v-if="account.manageable && assignsRoles && account.id !== session.user?.id"
            type="button"
            class="btn btn--small"
            :aria-label="`Modifier les rôles de ${account.email}`"
            @click="edit(account, $event)"
          >
            <ShieldCheck aria-hidden="true" :size="16" />Modifier les rôles
          </button>
          <button
            v-if="account.manageable && assignsRoles"
            type="button"
            class="btn btn--small"
            :aria-label="`Modifier les coordonnées de ${account.email}`"
            @click="editContact(account, $event)"
          >
            <Contact aria-hidden="true" :size="16" />Coordonnées
          </button>
          <button
            v-if="account.manageable && account.id !== session.user?.id"
            type="button"
            class="btn btn--small"
            :aria-label="`${account.active ? 'Désactiver' : 'Réactiver'} ${account.email}`"
            @click="toggle(account)"
          >
            {{ account.active ? 'Désactiver' : 'Réactiver' }}
          </button>

          <span v-if="!account.manageable" class="hint">Réservé aux administrateurs</span>
        </td>
      </tr>
    </DataTable>

    <form
      v-if="editing"
      class="card create"
      aria-labelledby="edit-roles-title"
      @submit.prevent="saveRoles"
    >
      <h2 id="edit-roles-title" ref="editTitle" tabindex="-1">
        Rôles de {{ editing.account.email }}
      </h2>
      <fieldset class="field roles">
        <legend>Rôles (au moins un)</legend>
        <label v-for="role in ROLES" :key="role" class="role-option">
          <input
            v-model="editing.roles"
            type="checkbox"
            :value="role"
            :disabled="role === 'consultant' && !!editing.account.consultant_id"
          />
          {{ ROLE_LABELS[role] }}
        </label>
      </fieldset>
      <template v-if="editing.roles.includes('consultant') && !editing.account.consultant_id">
        <div class="field">
          <label for="edit-first-name">Prénom</label>
          <input id="edit-first-name" v-model="editing.first_name" type="text" required />
        </div>
        <div class="field">
          <label for="edit-last-name">Nom</label>
          <input id="edit-last-name" v-model="editing.last_name" type="text" required />
        </div>
      </template>
      <button class="btn btn--primary" type="submit">
        <Save aria-hidden="true" :size="16" />Enregistrer les rôles
      </button>
      <button class="btn" type="button" @click="closeEditor">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
    </form>

    <form
      v-if="contactEditing"
      class="card create"
      aria-labelledby="edit-contact-title"
      @submit.prevent="saveContact"
    >
      <h2 id="edit-contact-title" ref="contactTitle" tabindex="-1">
        Coordonnées de {{ contactEditing.account.email }}
      </h2>
      <p id="contact-hint" class="hint">
        Affichées dans l'encart « Ingénieur d'affaires » des CV que ce compte partage.
      </p>
      <div class="field">
        <label for="contact-name">Nom affiché</label>
        <input
          id="contact-name"
          v-model="contactEditing.name"
          type="text"
          autocomplete="off"
          aria-describedby="contact-hint"
        />
      </div>
      <div class="field">
        <label for="contact-phone">Téléphone</label>
        <input
          id="contact-phone"
          v-model="contactEditing.phone"
          type="tel"
          autocomplete="off"
          aria-describedby="contact-hint"
        />
      </div>
      <button class="btn btn--primary" type="submit">
        <Save aria-hidden="true" :size="16" />Enregistrer les coordonnées
      </button>
      <button class="btn" type="button" @click="closeContactEditor">
        <Undo2 aria-hidden="true" :size="16" />Annuler
      </button>
    </form>

    <form class="card create" aria-labelledby="create-title" @submit.prevent="create">
      <h2 id="create-title">{{ assignsRoles ? 'Nouveau compte' : 'Nouveau consultant' }}</h2>
      <div class="field">
        <label for="email">E-mail</label>
        <input id="email" v-model="form.email" type="email" required />
      </div>
      <fieldset v-if="assignsRoles" class="field roles">
        <legend>Rôles (au moins un)</legend>
        <label v-for="role in ROLES" :key="role" class="role-option">
          <input v-model="form.roles" type="checkbox" :value="role" />
          {{ ROLE_LABELS[role] }}
        </label>
      </fieldset>
      <template v-if="!assignsRoles || form.roles.includes('consultant')">
        <div class="field">
          <label for="first-name">Prénom</label>
          <input id="first-name" v-model="form.first_name" type="text" required />
        </div>
        <div class="field">
          <label for="last-name">Nom</label>
          <input id="last-name" v-model="form.last_name" type="text" required />
        </div>
      </template>
      <template v-if="assignsRoles">
        <div class="field">
          <label for="name">Nom affiché (facultatif)</label>
          <input
            id="name"
            v-model="form.name"
            type="text"
            autocomplete="off"
            aria-describedby="create-contact-hint"
          />
        </div>
        <div class="field">
          <label for="phone">Téléphone (facultatif)</label>
          <input
            id="phone"
            v-model="form.phone"
            type="tel"
            autocomplete="off"
            aria-describedby="create-contact-hint"
          />
        </div>
        <p id="create-contact-hint" class="hint">
          Pour un commercial : affichés dans l'encart « Ingénieur d'affaires » des CV qu'il partage.
        </p>
      </template>
      <button class="btn btn--primary" type="submit">
        <UserPlus aria-hidden="true" :size="16" />Créer le compte
      </button>
    </form>

    <p class="hint note">
      Les RH créent, réinitialisent et désactivent les comptes consultant ; l'administrateur gère
      tous les comptes et leurs rôles. À la création ou à la réinitialisation, l'application génère
      un mot de passe provisoire, valable 72 h, transmis par la personne qui l'a demandé ; il doit
      être changé à la première connexion. Aucun e-mail n'est envoyé.
    </p>
  </section>
</template>

<style scoped lang="scss">
// Accounts table next to the creation card; header, notices and the closing note take the full width.
.accounts {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem);
  gap: 0 1.5rem;
  align-items: start;

  > .page-header,
  > .issued,
  > .message,
  > .note {
    grid-column: 1 / -1;
  }

  @media (width <= 64rem) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.issued {
  border: 2px solid var(--color-primary);
}

.email {
  font-weight: 700;
  overflow-wrap: anywhere;

  .contact {
    display: block;
    color: var(--color-muted);
    font-size: 0.875rem;
    font-weight: 400;
  }
}

.row-actions {
  @media (width > 48rem) {
    white-space: nowrap;
  }

  .btn {
    display: flex;
    margin: 0.125rem 0;
  }
}

.roles {
  border: 0;
  padding: 0;
  min-inline-size: 0;

  legend {
    padding: 0;
    margin-bottom: 0.375rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--color-text-soft);
  }

  .role-option {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.75rem;
  }
}

.create {
  .btn--primary {
    width: 100%;
    min-height: 2.75rem;
  }
}
</style>
