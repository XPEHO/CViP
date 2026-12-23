<script setup lang="ts">
/** Window of the personal links just created, whose passwords are shown only once: each is copied, then passed on. */
import { reactive, ref, watch } from 'vue'
import { Copy } from '@lucide/vue'
import { publicLinkUrl } from '@/api/cv/cv.api'
import type { IssuedLink } from '@/api/cv/cv.api'
import ModalDialog from '@/components/ModalDialog.vue'

const props = defineProps<{ open: boolean; links: IssuedLink[] }>()
const emit = defineEmits<{
  /** Everything was passed on: the passwords may be forgotten. */
  done: []
  close: []
}>()

/** Ids of the links whose password is shown. */
const revealed = reactive(new Set<string>())
const message = ref('')

watch(
  () => props.open,
  () => {
    message.value = ''
    revealed.clear()
  },
)

/** Shows or masks the password of a link. */
function toggleReveal(id: string): void {
  if (!revealed.delete(id)) revealed.add(id)
}

/** Copies a text to the clipboard, then says what was copied or that the browser refused. */
async function copy(text: string, what: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    message.value = `${what} copié`
  } catch {
    message.value = 'Copie refusée par le navigateur'
  }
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
        <button
          type="button"
          class="btn"
          :aria-label="`Copier le lien de ${link.name}`"
          @click="copy(publicLinkUrl(link.path), `Lien de ${link.name}`)"
        >
          <Copy aria-hidden="true" :size="16" />Copier le lien
        </button>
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
        <button
          type="button"
          class="btn"
          :aria-label="`Copier le mot de passe de ${link.name}`"
          @click="copy(link.password, `Mot de passe de ${link.name}`)"
        >
          <Copy aria-hidden="true" :size="16" />Copier le mot de passe
        </button>
      </div>
    </section>
    <output class="copied">{{ message }}</output>
    <template #actions>
      <button type="button" class="btn btn--primary" data-autofocus @click="emit('done')">
        J’ai tout transmis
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

.copied {
  display: block;
  margin-top: 0.75rem;
  color: var(--color-success);
  font-weight: 600;

  &:empty {
    margin: 0;
  }
}
</style>
