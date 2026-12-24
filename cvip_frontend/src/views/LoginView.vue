<script setup lang="ts">
/** Login page: e-mail and password of an account created by HR (no SSO, no e-mail). */
import { LogIn } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { homeOf } from '@/router/home'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()
const route = useRoute()
const { status, pending, attempt } = useActionStatus()

const email = ref('')
const password = ref('')
/** Whether the server refused the e-mail and password: the two fields are then flagged as invalid. */
const refused = computed(() => status.value?.code === 'INVALID_CREDENTIALS')

/** Signs in, then goes to the requested page or to the home page of the role. */
async function submit(): Promise<void> {
  await attempt(async () => {
    const user = await session.login(email.value, password.value)
    const next = typeof route.query.suite === 'string' ? route.query.suite : null
    await router.push(user.must_change_password || !next ? homeOf(user) : next)
  })
}
</script>

<template>
  <section class="login">
    <form class="card login__card" @submit.prevent="submit">
      <BrandMark />
      <h1>Connexion</h1>
      <p class="login__intro">
        Votre compte est créé par les RH (consultants) ou par un administrateur, qui vous attribue
        votre rôle (consultant, commercial, manager, RH, administrateur).
      </p>
      <div class="field">
        <label for="email">Adresse e-mail</label>
        <input
          id="email"
          v-model="email"
          type="email"
          autocomplete="username"
          required
          :aria-invalid="refused || undefined"
          :aria-describedby="refused ? 'login-error' : undefined"
        />
      </div>
      <div class="field">
        <label for="password">Mot de passe</label>
        <input
          id="password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
          :aria-invalid="refused || undefined"
          :aria-describedby="refused ? 'login-error' : undefined"
        />
      </div>
      <output v-if="status" id="login-error" :class="`message message--${status.kind}`">{{
        status.text
      }}</output>
      <button class="btn btn--primary" type="submit" :disabled="pending">
        <LogIn aria-hidden="true" :size="16" />Se connecter
      </button>
      <p class="hint">
        Première connexion : utilisez le mot de passe provisoire transmis par les RH, puis
        choisissez le vôtre. Mot de passe oublié ? Demandez une réinitialisation aux RH ou à un
        administrateur.
      </p>
    </form>
  </section>
</template>

<style scoped lang="scss">
.login {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 3rem 1.5rem;

  &__card {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
    width: 26.25rem;
    max-width: 100%;
    margin: 0;

    h1 {
      margin: 0.25rem 0 0;
      font-size: 1.5rem;
    }

    .field {
      margin: 0;
    }

    .btn--primary {
      min-height: 3rem;
    }

    .hint,
    p {
      margin: 0;
    }
  }

  &__intro {
    color: var(--color-muted);
    font-size: 0.875rem;
  }
}
</style>
