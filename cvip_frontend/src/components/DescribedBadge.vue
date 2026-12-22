<script setup lang="ts">
/** Badge telling whether the consultant has described a mission. */
defineProps<{ described: boolean }>()
</script>

<template>
  <span class="badge" :class="described ? 'badge--success' : 'badge--warning'">
    {{ described ? 'Complète' : 'À compléter' }}
  </span>
</template>
