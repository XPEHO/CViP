<script setup lang="ts">
/** « Qui a reçu mon CV »: the shares of the versions of the signed-in consultant, read only. */
import { onMounted, ref } from 'vue'
import { listAllShares } from '@/api/shares/shares.api'
import type { ListedShare } from '@/api/shares/shares.api'
import ShareCard from '@/components/ShareCard.vue'
import { useActionStatus } from '@/composables/useActionStatus'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const { status, attempt } = useActionStatus()
/** Shares, those that ended included; `null` until loaded. */
const shares = ref<ListedShare[] | null>(null)

onMounted(() =>
  attempt(async () => {
    // Named: a consultant who also works with the clients may read the shares of every consultant.
    const consultant_id = session.user?.consultant_id ?? ''
    shares.value = await listAllShares({ consultant_id, include_ended: true })
  }),
)
</script>

<template>
  <section class="page">
    <header class="page-header">
      <div>
        <h1>Qui a reçu mon CV</h1>
        <p class="page-header__subtitle">
          Les versions de votre CV envoyées à des clients par les commerciaux.
        </p>
      </div>
    </header>
    <output v-if="status" :class="`message message--${status.kind}`">{{ status.text }}</output>
    <div v-if="shares" class="shares">
      <ShareCard
        v-for="share in shares"
        :key="share.id"
        :share="share"
        :version="share.version.name"
        :client="share.client?.name ?? null"
      >
        <template #title>{{ share.version.name }}</template>
      </ShareCard>
      <p v-if="shares.length === 0" class="card empty">
        Votre CV n’a encore été partagé avec personne.
      </p>
    </div>
  </section>
</template>

<style scoped lang="scss">
.shares {
  display: grid;
  gap: 1rem;
}
</style>
