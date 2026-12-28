<script setup lang="ts">
/** « Rôles et droits »: what each role may do, as the server applies it. */
import { computed, onMounted, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ROLE_LABELS, listRights } from '@/api/auth/auth.api'
import type { Right, UserRole } from '@/api/auth/auth.api'
import DataTable from '@/components/DataTable.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { RouteName } from '@/router/route-name'

/** Words of each right, in the order of the table; one the server adds later is shown by its code. */
const LABELS: Record<Right['capability'], string> = {
  editOwnCv: 'Modifier son propre CV',
  readAllCvs: 'Voir tous les CV, versions et partages',
  editAnyMasterCv: 'Modifier le CV maître d’un consultant',
  writeVersions: 'Créer, modifier et partager des versions',
  manageClients: 'Gérer les clients et leurs contacts',
  manageProjects: 'Gérer les projets et les missions',
  readMissions: 'Voir qui est en mission',
  manageAccounts: 'Gérer les comptes des consultants',
  assignRoles: 'Donner les rôles et gérer les autres comptes',
  writeReferentials: 'Gérer les référentiels',
  manageSettings: 'Changer les réglages',
}
const ORDER = Object.keys(LABELS)
const ROLES = Object.keys(ROLE_LABELS) as UserRole[]

const { status, attempt } = useActionStatus()
const rights = shallowRef<Right[]>([])
const rows = computed(() =>
  rights.value.toSorted((a, b) => ORDER.indexOf(a.capability) - ORDER.indexOf(b.capability)),
)

onMounted(() =>
  attempt(async () => {
    rights.value = await listRights()
  }),
)
</script>

<template>
  <section class="page">
    <nav class="page-header__eyebrow crumbs" aria-label="Fil d’Ariane">
      <RouterLink :to="{ name: RouteName.Accounts }">Comptes</RouterLink>
      <span aria-hidden="true">/</span>
      <span aria-current="page">Rôles et droits</span>
    </nav>
    <header class="page-header">
      <div>
        <h1>Rôles et droits</h1>
        <p class="page-header__subtitle">Une personne qui a plusieurs rôles cumule leurs droits.</p>
      </div>
    </header>

    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>

    <DataTable v-if="rows.length > 0" caption="Rôles et droits">
      <template #head>
        <tr>
          <th scope="col">Droit</th>
          <th v-for="role in ROLES" :key="role" scope="col">{{ ROLE_LABELS[role] }}</th>
        </tr>
      </template>
      <tr v-for="right in rows" :key="right.capability">
        <th scope="row">{{ LABELS[right.capability] ?? right.capability }}</th>
        <td v-for="role in ROLES" :key="role">
          <span v-if="right.roles.includes(role)" class="badge badge--success">Oui</span>
          <template v-else>Non</template>
        </td>
      </tr>
    </DataTable>
  </section>
</template>

<style scoped lang="scss">
tbody th {
  color: var(--color-text);
  font-size: 0.9375rem;
  font-weight: 600;
}
</style>
