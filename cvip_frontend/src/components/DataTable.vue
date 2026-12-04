<script setup lang="ts">
/** Data table in a frame that scrolls by itself on a narrow screen, the keyboard included, so that the page never does. */
defineProps<{
  /** Name of the table, read out with it and given to its frame; not shown. */
  caption: string
}>()
</script>

<template>
  <!-- Focusable: a frame that scrolls must be reachable by keyboard. -->
  <section class="table-scroll" tabindex="0" :aria-label="caption">
    <table class="table card">
      <caption class="visually-hidden">
        {{
          caption
        }}
      </caption>
      <thead>
        <slot name="head" />
      </thead>
      <tbody>
        <slot />
      </tbody>
    </table>
  </section>
</template>
