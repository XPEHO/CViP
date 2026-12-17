<script setup lang="ts">
/** How the master CV differs for a rewritten text, under its field: the frame around both is drawn by the page. */
import DiffTag from '@/components/DiffTag.vue'
import DiffText from '@/components/DiffText.vue'

defineProps<{ before: string | null; after: string | null; note?: boolean }>()
</script>

<template>
  <div class="gap">
    <DiffTag kind="modified" />
    <p v-if="!after" class="gap__empty">Le CV maître n’a rien pour ce champ.</p>
    <DiffText class="gap__text" :before="before" :after="after" />
    <p v-if="note" class="hint">
      Repris seulement si la case « Reprendre aussi le titre, la synthèse et l’expertise IA » est
      cochée au report dans cette version.
    </p>
  </div>
</template>

<style scoped lang="scss">
.gap {
  display: grid;
  gap: 0.375rem;
  justify-items: start;

  &__text {
    justify-self: stretch;
  }

  &__empty,
  .hint {
    margin: 0;
    color: var(--color-warning);
  }
}
</style>
