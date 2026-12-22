<script setup lang="ts">
/** Account data of a client: business owner, company name, SIRET, address, e-mail domain and how the CVs may name it. */
import { computed, ref, useId } from 'vue'
import { CITATION_RULE_LABELS } from '@/api/clients/clients.api'
import type { Client } from '@/api/clients/clients.api'

const props = defineProps<{ client: Client }>()

const titleId = useId()

/** Lines of the address that are known. */
const lines = computed(() =>
  [
    props.client.address,
    [props.client.postal_code, props.client.city].filter(Boolean).join(' '),
    props.client.country,
  ].filter((line): line is string => !!line),
)
/** SIRET grouped by the usual blocks (3, 3, 3, 5 digits). */
const siret = computed(() =>
  props.client.siret?.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, '$1 $2 $3 $4'),
)

/** Citation rule, with the label shown instead of the name when there is one. */
const citation = computed(() =>
  [CITATION_RULE_LABELS[props.client.citation_rule], props.client.anonymized_label]
    .filter(Boolean)
    .join(' : '),
)

const heading = ref<HTMLHeadingElement | null>(null)

defineExpose({
  /** Gives the focus to the heading: the page does it when a form closes, so the keyboard keeps its place. */
  focus: () => heading.value?.focus(),
})
</script>

<template>
  <section class="card account" :aria-labelledby="titleId">
    <h2 :id="titleId" ref="heading" tabindex="-1">Compte</h2>
    <dl>
      <div>
        <dt>Responsable d’affaires</dt>
        <dd>{{ client.owner_name }}</dd>
      </div>
      <div>
        <dt>Raison sociale</dt>
        <dd>{{ client.name }}</dd>
      </div>
      <div>
        <dt>SIRET</dt>
        <dd>{{ siret ?? 'Non renseigné' }}</dd>
      </div>
      <div>
        <dt>Adresse</dt>
        <dd v-if="lines.length > 0">
          <span v-for="line in lines" :key="line" class="line">{{ line }}</span>
        </dd>
        <dd v-else>Non renseigné</dd>
      </div>
      <div>
        <dt>Domaine e-mail</dt>
        <dd>{{ client.email_domain ?? 'Non renseigné' }}</dd>
      </div>
      <div>
        <dt>Présentation sur les CV</dt>
        <dd>{{ citation }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped lang="scss">
dl {
  margin: 0;

  div {
    padding: 0.625rem 0;
    border-bottom: 1px solid var(--color-border-soft);

    &:last-child {
      border-bottom: 0;
    }
  }

  dt {
    color: var(--color-muted);
    font-size: 0.75rem;
  }

  dd {
    margin: 0.125rem 0 0;
    font-weight: 600;
  }

  .line {
    display: block;
  }
}
</style>
