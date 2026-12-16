<script setup lang="ts">
/** Sharing of a version: new share form, personal links and passwords to pass on, shares sent with their views and revocation. */
import { nextTick, reactive, ref, watch } from 'vue'
import { publicLinkUrl } from '@/api/cv/cv.api'
import type { IssuedLink, NewShare, Share } from '@/api/cv/cv.api'
import { SHARE_STATE_LABELS, shareState } from '@/services/share-state'
import ShareRecipientsTable from './ShareRecipientsTable.vue'

const props = defineProps<{
  shares: Share[]
  /** Links just created, whose passwords are only shown now. */
  issued: IssuedLink[]
  canEdit: boolean
  /** Archived version: its links are cut and it can no longer be shared. */
  archived?: boolean
  /** Version of a deactivated consultant: it can no longer be shared. */
  consultantInactive?: boolean
}>()

const emit = defineEmits<{
  create: [values: NewShare]
  revokeRecipient: [id: string]
  revokeShare: [id: string]
}>()

const issuedBlock = ref<HTMLElement | null>(null)
// The links appear once: the focus goes to them, so that they are read out.
watch(
  () => props.issued,
  async (links) => {
    if (links.length === 0) return
    await nextTick()
    issuedBlock.value?.focus()
  },
)

const recipients = ref([{ name: '', email: '' }])
const days = ref(30)
const allowDownload = ref(false)
/** Ids of the issued links whose password is currently shown. */
const revealed = reactive(new Set<string>())
const now = new Date()

/** Asks for the creation of the share, then empties the form. */
function submit(): void {
  emit('create', {
    recipients: recipients.value,
    expires_in_days: days.value,
    allow_download: allowDownload.value,
  })
  recipients.value = [{ name: '', email: '' }]
}

/** Shows or masks the password of an issued link. */
function toggleReveal(id: string): void {
  if (!revealed.delete(id)) revealed.add(id)
}

/** Copies a text to the clipboard. */
async function copy(text: string): Promise<void> {
  await navigator.clipboard.writeText(text)
}
</script>

<template>
  <section class="share">
    <div class="share__new">
      <section v-if="canEdit && consultantInactive" class="card share__inactive">
        <h2>Nouveau partage</h2>
        <p>Le consultant est désactivé : cette version ne se partage plus.</p>
      </section>
      <section v-else-if="canEdit && archived" class="card share__archived">
        <h2>Nouveau partage</h2>
        <p>
          Cette version est archivée : ses liens sont coupés et elle ne se partage plus.
          Dupliquez-la pour la partager de nouveau avec des corrections.
        </p>
      </section>
      <form v-else-if="canEdit" class="card" @submit.prevent="submit">
        <h2>Nouveau partage</h2>
        <fieldset>
          <legend>Destinataires</legend>
          <p class="hint">
            Un lien personnel et un mot de passe sont générés pour chaque destinataire.
          </p>
          <div v-for="(recipient, i) in recipients" :key="i" class="recipient">
            <label :for="`r-name-${i}`" class="visually-hidden"
              >Nom du destinataire {{ i + 1 }}</label
            >
            <input
              :id="`r-name-${i}`"
              v-model="recipient.name"
              type="text"
              placeholder="Nom"
              required
            />
            <label :for="`r-email-${i}`" class="visually-hidden"
              >E-mail du destinataire {{ i + 1 }}</label
            >
            <input
              :id="`r-email-${i}`"
              v-model="recipient.email"
              type="email"
              placeholder="E-mail"
              required
            />
            <button
              v-if="recipients.length > 1"
              type="button"
              class="btn btn--small"
              :aria-label="`Retirer le destinataire ${i + 1}`"
              @click="recipients.splice(i, 1)"
            >
              Retirer
            </button>
          </div>
          <button
            type="button"
            class="btn btn--small"
            @click="recipients.push({ name: '', email: '' })"
          >
            + Ajouter un destinataire
          </button>
        </fieldset>
        <div class="field">
          <label for="days">Validité (jours)</label>
          <input id="days" v-model.number="days" type="number" min="1" max="90" />
        </div>
        <div class="check">
          <input id="download" v-model="allowDownload" type="checkbox" />
          <label for="download">Autoriser le téléchargement du PDF</label>
        </div>
        <button class="btn btn--primary" type="submit">Générer les liens</button>
      </form>

      <section
        v-if="issued.length"
        ref="issuedBlock"
        class="card issued"
        aria-label="Liens générés"
        tabindex="-1"
      >
        <p>
          <strong>À transmettre maintenant :</strong> les mots de passe ne seront plus affichés.
          Envoyez le lien et le mot de passe par deux canaux différents.
        </p>
        <ul>
          <li v-for="link in issued" :key="link.id">
            <strong>{{ link.name }}</strong> ({{ link.email }})<br />
            Lien : <code>{{ publicLinkUrl(link.path) }}</code>
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`Copier le lien de ${link.name}`"
              @click="copy(publicLinkUrl(link.path))"
            >
              Copier le lien
            </button>
            <br />
            Mot de passe :
            <code>{{ revealed.has(link.id) ? link.password : '••••••••••••' }}</code>
            <!-- A toggle keeps one name: its pressed state says whether the password is shown. -->
            <button
              type="button"
              class="btn btn--small"
              :aria-pressed="revealed.has(link.id)"
              :aria-label="`Afficher le mot de passe de ${link.name}`"
              @click="toggleReveal(link.id)"
            >
              Afficher
            </button>
            <button
              type="button"
              class="btn btn--small"
              :aria-label="`Copier le mot de passe de ${link.name}`"
              @click="copy(link.password)"
            >
              Copier le mot de passe
            </button>
          </li>
        </ul>
      </section>
    </div>

    <div class="card share__sent">
      <h2>Partages envoyés</h2>
      <p v-if="shares.length === 0" class="hint">Cette version n'a pas encore été partagée.</p>
      <template v-for="share in shares" :key="share.id">
        <p class="share__head">
          <span class="badge" :class="{ 'badge--success': shareState(share, now) === 'active' }">
            {{ SHARE_STATE_LABELS[shareState(share, now)] }}
          </span>
          Créé le {{ new Date(share.created_at).toLocaleDateString('fr-FR') }}, expire le
          {{ new Date(share.expires_at).toLocaleDateString('fr-FR') }}
          <button
            v-if="canEdit && !share.revoked_at"
            type="button"
            class="btn btn--small btn--danger"
            @click="emit('revokeShare', share.id)"
          >
            Révoquer tout le partage
          </button>
        </p>
        <ShareRecipientsTable
          :share="share"
          :can-edit="canEdit"
          @revoke="emit('revokeRecipient', $event)"
        />
      </template>
    </div>
  </section>
</template>

<style scoped lang="scss">
// New share on the left, shares already sent on the right; stacked on small screens.
.share {
  display: grid;
  grid-template-columns: minmax(16rem, 24rem) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;

  @media (width <= 64rem) {
    grid-template-columns: minmax(0, 1fr);
  }

  &__new {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;

    .card {
      margin-bottom: 0;
    }
  }

  &__sent {
    margin-bottom: 0;
  }

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 1rem 0 0.5rem;

    .btn {
      margin-left: auto;
    }
  }
}

fieldset {
  border: none;
  padding: 0;
  margin: 0 0 0.75rem;
}

legend {
  padding: 0;
  font-size: 0.8125rem;
  font-weight: 700;
}

.recipient {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.issued {
  background: var(--color-primary-faint);
  border-color: var(--color-primary-line);
  color: var(--color-primary-hover);

  ul {
    margin: 0;
    padding-left: 1.25rem;
  }

  li {
    margin-bottom: 0.75rem;
  }

  code {
    word-break: break-all;
  }
}
</style>
