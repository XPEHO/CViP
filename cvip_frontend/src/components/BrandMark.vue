<script setup lang="ts">
/** Application mark: square "CV" logo followed by the name of the application and of the company. */
</script>

<template>
  <span class="brand">
    <span class="brand__logo" aria-hidden="true">CV</span>
    <span class="brand__name">
      <!-- The space keeps the two words apart when the name is read out or copied. -->
      <b>CVthèque</b> <span>XPEHO</span>
    </span>
  </span>
</template>

<style scoped lang="scss">
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  color: var(--color-text);

  &__logo {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: var(--radius-sm);
    background: var(--color-primary);
    color: var(--color-on-primary);
    font-size: 0.875rem;
    font-weight: 800;
  }

  &__name {
    display: flex;
    flex-direction: column;
    line-height: 1.2;

    b {
      font-size: 1.125rem;
    }

    span {
      font-size: 0.75rem;
      color: var(--color-muted);
    }
  }
}
</style>
