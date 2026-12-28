<script setup lang="ts">
/** 3, 2, 1, GO! while the start lights change; `stage` 0 hides it. */
defineProps<{ stage: number }>()

const texts = ['', '3', '2', '1', 'GO!']
</script>

<template>
  <div
    class="pointer-events-none absolute inset-x-0 top-[40%] text-center md:top-[30%]"
    role="status"
  >
    <!-- A new key plays the animation again -->
    <p
      v-if="texts[stage]"
      :key="stage"
      :class="[
        'animate-count text-9xl leading-none font-black italic text-shadow-lg text-shadow-dusk-950/60 motion-reduce:animate-none md:text-[12rem]',
        stage === 4 ? 'text-emerald-300 [animation-duration:1.1s]' : 'text-white',
      ]"
    >
      {{ texts[stage] }}
    </p>
  </div>
</template>
