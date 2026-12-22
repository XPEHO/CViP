<script setup lang="ts">
/** Text typed in limited Markdown (paragraphs, bullet lists, bold, italics), read as it is on the CV. */
import { computed } from 'vue'
import { parseMarkdown } from 'cvip_cv_render/markdown'
import type { MdRun } from 'cvip_cv_render/markdown'

const props = defineProps<{ text: string }>()

const blocks = computed(() => parseMarkdown(props.text))

/** Element that carries the formatting of a run. */
function tagOf(run: MdRun): string {
  if (run.bold) return 'strong'
  return run.italic ? 'em' : 'span'
}
</script>

<template>
  <div class="markdown">
    <template v-for="(block, index) in blocks" :key="index">
      <p v-if="block.type === 'paragraph'">
        <template v-for="(line, row) in block.lines" :key="row">
          <br v-if="row > 0" />
          <component :is="tagOf(run)" v-for="(run, rank) in line" :key="rank">{{
            run.text
          }}</component>
        </template>
      </p>
      <ul v-else>
        <li v-for="(item, row) in block.items" :key="row">
          <component :is="tagOf(run)" v-for="(run, rank) in item" :key="rank">{{
            run.text
          }}</component>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped lang="scss">
.markdown {
  overflow-wrap: anywhere;

  p,
  ul {
    margin: 0 0 0.5rem;
  }

  ul {
    padding-left: 1.25rem;
    list-style: disc;
  }

  > :last-child {
    margin-bottom: 0;
  }
}
</style>
