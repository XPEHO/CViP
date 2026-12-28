<script setup lang="ts">
/** Something waiting for a decision: an icon, what it is about and the answers. */
</script>

<template>
  <div class="waiting">
    <span class="waiting__icon" aria-hidden="true"><slot name="icon" /></span>
    <div class="waiting__text"><slot /></div>
    <div class="actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped lang="scss">
.waiting {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.875rem;

  &__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.625rem;
    height: 2.625rem;
    border-radius: 0.6875rem;
    background: var(--color-primary-soft);
    color: var(--color-primary-ink);
  }

  &__text {
    flex: 1 1 17.5rem;
    min-width: 0;
    overflow-wrap: anywhere;

    :deep(p) {
      margin: 0;
    }
  }

  // On a phone the answers take their own line.
  @media (width <= 40rem) {
    .actions {
      flex-basis: 100%;
    }
  }
}
</style>
