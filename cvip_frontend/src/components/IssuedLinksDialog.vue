<script setup lang="ts">
/** Window of the personal links just created, whose passwords are shown only once: each is copied, then passed on. */
import { Check } from '@lucide/vue'
import { reactive, watch } from 'vue'
import { publicLinkUrl } from '@/api/shares/shares.api'
import type { IssuedLink } from '@/api/shares/shares.api'
import CopyButton from '@/components/CopyButton.vue'
import ModalDialog from '@/components/ModalDialog.vue'

const props = defineProps<{ open: boolean; links: IssuedLink[] }>()
const emit = defineEmits<{
  /** Everything was passed on: the passwords may be forgotten. */
  done: []
  close: []
}>()

/** Ids of the links whose password is shown. */
const revealed = reactive(new Set<string>())

watch(
  () => props.open,
  () => {
    revealed.clear()
  },
)

/** Shows or masks the password of a link. */
function toggleReveal(id: string): void {
  if (!revealed.delete(id)) revealed.add(id)
}
</script>

<template>
  <ModalDialog :open="open" title="Liens à transmettre" @close="emit('close')">
    <p class="alert">
      <strong>Copiez-les maintenant.</strong> Les mots de passe ne seront plus affichés. Envoyez le
      lien et le mot de passe par deux moyens différents.
    </p>
    <section v-for="link in links" :key="link.id" class="link item-box" :aria-label="link.name">
      <h3>{{ link.name }}</h3>
      <p class="hint">{{ link.email }}</p>
      <div class="link__row">
        <span class="link__text">{{ publicLinkUrl(link.path) }}</span>
        <CopyButton :text="publicLinkUrl(link.path)" label="Copier le lien" :owner="link.name" />
      </div>
      <div class="link__row">
        <span class="link__text"
          >Mot de passe :
          <strong>{{ revealed.has(link.id) ? link.password : '••••••••' }}</strong></span
        >
        <!-- A toggle keeps one name: its pressed state says whether the password is shown. -->
        <button
          type="button"
          class="btn"
          :aria-pressed="revealed.has(link.id)"
          :aria-label="`Afficher le mot de passe de ${link.name}`"
          @click="toggleReveal(link.id)"
        >
          Afficher
        </button>
        <CopyButton :text="link.password" label="Copier le mot de passe" :owner="link.name" />
      </div>
    </section>
    <template #actions>
      <button type="button" class="btn btn--primary" data-autofocus @click="emit('done')">
        <Check aria-hidden="true" :size="16" />J’ai tout transmis
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.link {
  display: grid;
  gap: 0.5rem;
  margin-top: 1rem;

  p {
    margin: 0;
  }

  &__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  &__text {
    flex: 1 1 11rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }
}
</style>
