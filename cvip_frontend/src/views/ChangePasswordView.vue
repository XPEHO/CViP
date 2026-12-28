<script setup lang="ts">
/** Page behind the password window after a temporary password: nothing else of the application answers until it is replaced. */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import PasswordDialog from '@/components/PasswordDialog.vue'
import { homeOf } from '@/router/home'
import { RouteName } from '@/router/route-name'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()
const required = computed(() => session.user?.must_change_password ?? false)

/** Opens the main screen of the role. */
async function goHome(): Promise<void> {
  if (session.user) await router.push(homeOf(session.user))
}

/** Ends the session and goes back to the login page. */
async function logout(): Promise<void> {
  await session.logout()
  await router.push({ name: RouteName.Login })
}
</script>

<template>
  <section class="page">
    <h1 class="visually-hidden">Changer mon mot de passe</h1>
    <PasswordDialog
      :open="session.user !== null"
      :required="required"
      @changed="goHome"
      @close="goHome"
      @logout="logout"
    />
  </section>
</template>
