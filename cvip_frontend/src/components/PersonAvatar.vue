<script setup lang="ts">
/** Round avatar with the initials of a person; decorative, the name is always written next to it. */
import { computed } from 'vue'
import { hueOf, initialsOf } from '@/services/person'

const props = withDefaults(defineProps<{ name: string; size?: 'small' | 'medium' | 'large' }>(), {
  size: 'medium',
})

const initials = computed(() => initialsOf(props.name))
const hue = computed(() => hueOf(props.name))
</script>

<template>
  <!-- Drawn by the style sheet: as text, the initials would count in the name of the button around them. -->
  <span
    :class="['avatar', `avatar--${size}`, `avatar--hue-${hue}`]"
    :data-initials="initials"
    aria-hidden="true"
  />
</template>

<style scoped lang="scss">
@use 'sass:list';

$hues: (
  0: #dbe8ff #0b4296,
  1: #d9f1e1 #17613a,
  2: #ffe9c7 #7a4700,
  3: #eadffc #55309a,
  4: #fbdde4 #8e1f3f,
  5: #d5eff2 #0f5561,
);

.avatar {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  font-size: 0.9375rem;
  font-weight: 800;

  &::before {
    content: attr(data-initials);
  }

  &--small {
    width: 2rem;
    height: 2rem;
    font-size: 0.75rem;
  }

  &--large {
    width: 3.5rem;
    height: 3.5rem;
    font-size: 1.3125rem;
  }

  @each $hue, $colors in $hues {
    &--hue-#{$hue} {
      background: list.nth($colors, 1);
      color: list.nth($colors, 2);
    }
  }
}
</style>
