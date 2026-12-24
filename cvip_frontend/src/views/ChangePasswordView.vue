<script setup lang="ts">
/** Password change page, required after a temporary password given by HR. */
import { Save } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useActionStatus } from '@/composables/useActionStatus'
import { homeOf } from '@/router/home'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()
const { status, pending, attempt, fail } = useActionStatus()

const current = ref('')
const next = ref('')
const confirmation = ref('')
/** The two entries of the new password differ (checked before calling the server). */
const mismatch = ref(false)
const required = computed(() => session.user?.must_change_password ?? false)

/** Field flagged as invalid by the last failure, so that it is announced with its message. */
const invalidField = computed(() => {
  if (mismatch.value) return 'confirmation'
  if (status.value?.code === 'INVALID_CURRENT_PASSWORD') return 'current'
  if (status.value?.code === 'WEAK_PASSWORD') return 'next'
  return null
})

/** Changes the password, then opens the main screen of the role. */
async function submit(): Promise<void> {
  mismatch.value = next.value !== confirmation.value
  if (mismatch.value) {
    fail('Les deux saisies du nouveau mot de passe sont différentes.')
    return
  }
  await attempt(async () => {
    await session.changePassword(current.value, next.value)
    if (session.user) await router.push(homeOf(session.user))
  })
}
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <p class="page-header__eyebrow">Mon compte</p>
        <h1>Changer mon mot de passe</h1>
      </div>
    </header>
    <p v-if="required" class="alert password__alert">
      <strong>Première connexion :</strong> choisissez votre mot de passe pour remplacer le mot de
      passe provisoire.
    </p>
    <form class="card password__form" @submit.prevent="submit">
      <div class="field">
        <label for="current">Mot de passe actuel</label>
        <input
          id="current"
          v-model="current"
          type="password"
          autocomplete="current-password"
          required
          :aria-invalid="invalidField === 'current' || undefined"
          :aria-describedby="invalidField === 'current' ? 'password-error' : undefined"
        />
      </div>
      <div class="field">
        <label for="next">Nouveau mot de passe</label>
        <input
          id="next"
          v-model="next"
          type="password"
          autocomplete="new-password"
          :aria-describedby="invalidField === 'next' ? 'policy password-error' : 'policy'"
          :aria-invalid="invalidField === 'next' || undefined"
          required
        />
        <span id="policy" class="hint">
          Au moins 12 caractères, avec trois types parmi minuscules, majuscules, chiffres et
          symboles.
        </span>
      </div>
      <div class="field">
        <label for="confirmation">Confirmer le nouveau mot de passe</label>
        <input
          id="confirmation"
          v-model="confirmation"
          type="password"
          autocomplete="new-password"
          required
          :aria-invalid="invalidField === 'confirmation' || undefined"
          :aria-describedby="invalidField === 'confirmation' ? 'password-error' : undefined"
        />
      </div>
      <output v-if="status" id="password-error" :class="`message message--${status.kind}`">{{
        status.text
      }}</output>
      <button class="btn btn--primary" type="submit" :disabled="pending">
        <Save aria-hidden="true" :size="16" />Enregistrer
      </button>
    </form>
  </section>
</template>

<style scoped lang="scss">
.password__alert,
.password__form {
  max-width: 32rem;
}

.password__form .btn--primary {
  width: 100%;
  min-height: 2.75rem;
}
</style>
