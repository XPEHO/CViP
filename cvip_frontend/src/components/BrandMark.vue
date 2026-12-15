<script setup lang="ts">
/** Application mark: the icon of the application followed by the name of the application and of the company. */

// A bound URL: the compiler would turn a literal `src` into a module import, and this file is served as is from `public/`.
const logoUrl = '/cvip-icon.svg'
</script>

<template>
  <span class="brand">
    <!-- Decorative: the name next to the icon already says it. -->
    <img class="brand__logo" :src="logoUrl" alt="" width="40" height="40" />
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
    flex: none;
    width: 2.5rem;
    height: 2.5rem;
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
