<script setup lang="ts">
/** Dark glass with a fine light edge: whatever has to be read lies on it. */
withDefaults(defineProps<{ as?: string; tone?: 'plain' | 'right' | 'wrong' }>(), {
  as: 'div',
  tone: 'plain',
})

const edge = {
  plain: 'ring-white/15',
  right: 'ring-emerald-400',
  wrong: 'ring-rose-400',
}
</script>

<template>
  <!-- No blur: it would be worked out again for every picture of the race -->
  <component
    :is="as"
    :class="[
      'bg-dusk-950/80 text-white shadow-lg inset-shadow-2xs ring-1 shadow-dusk-950/30 inset-shadow-white/15',
      edge[tone],
    ]"
  >
    <slot />
  </component>
</template>
