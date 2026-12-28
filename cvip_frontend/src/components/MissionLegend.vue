<script setup lang="ts">
/** What the colours of the bars of the missions mean. */
defineProps<{
  /** Weeks before the end of a mission from which it stands out. */
  weeks: number
  /** Whether the rows are those of the clients, where nobody is shown without a mission. */
  byClient: boolean
}>()
</script>

<template>
  <ul class="legend" aria-label="Couleurs">
    <li><span class="swatch tone-running" aria-hidden="true"></span>En cours ou à venir</li>
    <li>
      <span class="swatch tone-soon" aria-hidden="true"></span>Se termine dans les
      {{ weeks }} semaines
    </li>
    <li v-if="!byClient">
      <span class="swatch tone-free" aria-hidden="true"></span>Disponible, sans mission
    </li>
  </ul>
</template>

<style scoped lang="scss">
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem 1.25rem;
  margin: 0 0 0.625rem;
  padding: 0;
  color: var(--color-muted);
  font-size: 0.8125rem;
  font-weight: 700;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: 0.4375rem;
  }
}

.swatch {
  width: 0.875rem;
  height: 0.875rem;
  border: 1px solid currentcolor;
  border-radius: 0.25rem;
}
</style>
