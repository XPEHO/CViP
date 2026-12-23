<script setup lang="ts">
/** Name and e-mail address of a person who will receive a link, on one line. */
import { X } from '@lucide/vue'

defineProps<{
  /** Start of the ids of its fields. */
  id: string
  /** Position among several recipients; `null` when alone: nothing tells it apart and it stays. */
  rank: number | null
}>()
const name = defineModel<string>('name', { required: true })
const email = defineModel<string>('email', { required: true })
const emit = defineEmits<{ remove: [] }>()
</script>

<template>
  <div class="recipient">
    <div class="field">
      <label :for="`${id}-name`"
        >Nom<span v-if="rank" class="visually-hidden"> du destinataire {{ rank }}</span></label
      >
      <input :id="`${id}-name`" v-model="name" type="text" autocomplete="off" required />
    </div>
    <div class="field">
      <label :for="`${id}-email`"
        >E-mail<span v-if="rank" class="visually-hidden"> du destinataire {{ rank }}</span></label
      >
      <input :id="`${id}-email`" v-model="email" type="email" autocomplete="off" required />
    </div>
    <button
      v-if="rank"
      type="button"
      class="btn btn--icon"
      :aria-label="`Retirer le destinataire ${rank}`"
      :title="`Retirer le destinataire ${rank}`"
      @click="emit('remove')"
    >
      <X aria-hidden="true" :size="18" />
    </button>
  </div>
</template>

<style scoped lang="scss">
.recipient {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;

  .field {
    flex: 1 1 0;
    min-width: 0;
    margin: 0;

    input {
      width: 100%;
      min-width: 0;
    }
  }

  .btn {
    margin-bottom: 0.25rem;
  }

  @media (width <= 22rem) {
    flex-wrap: wrap;

    .field {
      flex-basis: 100%;
    }
  }
}
</style>
