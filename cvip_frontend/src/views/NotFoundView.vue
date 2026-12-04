<script setup lang="ts">
/** Page displayed when the address matches no route of the application. */
import { RouterLink } from 'vue-router'
import { RouteName } from '@/router/route-name'
</script>

<template>
  <section class="not-found">
    <div class="card not-found__card">
      <p class="not-found__code" aria-hidden="true">404</p>
      <h1>Page introuvable</h1>
      <p>L'adresse demandée n'existe pas.</p>
      <RouterLink class="btn btn--primary" :to="{ name: RouteName.Home }"
        >Retour à l'accueil</RouterLink
      >
    </div>
  </section>
</template>

<style scoped lang="scss">
.not-found {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 70vh;
  padding: 3rem 1.5rem;

  &__card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
    width: 26.25rem;
    max-width: 100%;
    margin: 0;

    h1,
    p {
      margin: 0;
    }

    h1 {
      font-size: 1.5rem;
    }
  }

  &__code {
    color: var(--color-primary);
    font-size: 2.5rem;
    font-weight: 800;
    line-height: 1;
  }
}
</style>
