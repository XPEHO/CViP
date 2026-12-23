<script setup lang="ts">
/** Notice at the top of a panel, with the button that deals with what it says. */
import type { Component } from 'vue'

defineProps<{ actionLabel: string; icon: Component }>()
const emit = defineEmits<{ act: [] }>()
</script>

<template>
  <div class="alert notice">
    <span><slot /></span>
    <button type="button" class="btn" @click="emit('act')">
      <component :is="icon" aria-hidden="true" :size="16" />{{ actionLabel }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.625rem;
  margin: 0;
}
</style>
