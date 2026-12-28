<script setup lang="ts">
/** Window of a new version asked for from « Créer » or the search, whatever the page. */
import { watch } from 'vue'
import VersionCreateDialog from '@/components/VersionCreateDialog.vue'
import { versionAsked } from '@/composables/useCreateActions'
import { useToast } from '@/composables/useToast'
import { useVersionCreation } from '@/composables/useVersionCreation'

const creation = useVersionCreation()
const toast = useToast()

watch(versionAsked, async () => {
  await creation.startAny()
  // Without a window to say it in, the failure goes to the message of the application.
  if (!creation.choosing && creation.status) toast.show(creation.status.text)
})
</script>

<template>
  <VersionCreateDialog :creation="creation" />
</template>
