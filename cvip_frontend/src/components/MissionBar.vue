<script setup lang="ts">
/** Bar of the view of the missions: a mission or the time without one; what its colour says is also written. */
import { RouterLink } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'
import type { TimelineBar } from '@/services/mission-timeline'

defineProps<{
  bar: TimelineBar
  /** Page the bar opens; none for who may not open it. */
  to?: RouteLocationRaw
}>()
</script>

<template>
  <component
    :is="to ? RouterLink : 'span'"
    :to="to"
    :class="['bar', `bar--${bar.tone}`]"
    :title="[bar.text, bar.detail].filter(Boolean).join(', ')"
  >
    {{ bar.text }}<span v-if="bar.detail" class="visually-hidden">, {{ bar.detail }}</span>
  </component>
</template>

<style scoped lang="scss">
.bar {
  position: absolute;
  overflow: hidden;
  height: 2.125rem;
  padding: 0 0.625rem;
  border-radius: 0.4375rem;
  background: #cfe0f8;
  color: var(--color-primary-ink);
  font-size: 0.8125rem;
  font-weight: 700;
  line-height: 2.125rem;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;

  &--free {
    background: var(--color-danger-soft);
    color: var(--color-danger);
  }

  &--soon {
    background: var(--color-warning-soft);
    color: var(--color-warning);
  }
}

a.bar:hover {
  text-decoration: underline;
}
</style>
