<script setup lang="ts">
import { ref, watch } from 'vue'
import { CaretDownFilled, CaretUpFilled } from '@ant-design/icons-vue'
import GlassPanel from './GlassPanel.vue'

/** Place in the race. The number rolls up when you pass a rival and down when one passes you. */
const props = defineProps<{ place: number; cars: number }>()

const change = ref<'up' | 'down' | null>(null)
watch(
  () => props.place,
  (now, before) => (change.value = now < before ? 'up' : 'down'),
)
</script>

<template>
  <GlassPanel
    class="relative flex h-11 gap-1 rounded-2xl px-3.5 leading-none whitespace-nowrap md:h-18 md:px-4"
    role="img"
    :aria-label="`Place ${place} of ${cars}`"
  >
    <span
      class="relative self-center overflow-hidden text-4xl leading-11 font-black italic tabular-nums md:text-6xl md:leading-18"
    >
      <Transition
        enter-active-class="transition duration-300 ease-out motion-reduce:transition-none"
        leave-active-class="absolute inset-0 transition duration-300 ease-in motion-reduce:transition-none"
        :enter-from-class="change === 'up' ? 'translate-y-full' : '-translate-y-full'"
        :leave-to-class="change === 'up' ? '-translate-y-full' : 'translate-y-full'"
      >
        <span :key="place" :class="['block pr-1', place === 1 && 'text-ember-300']">{{
          place
        }}</span>
      </Transition>
    </span>
    <span class="self-center pt-2 text-lg font-extrabold text-dusk-200 md:pt-5 md:text-2xl">
      / {{ cars }}
    </span>
    <!-- Fades by itself: a new key starts it again -->
    <span
      v-if="change"
      :key="place"
      :class="[
        'absolute top-1/2 left-full z-10 -ml-1 -translate-y-1/2 animate-count md:top-full md:left-1/2 md:mt-5 md:ml-0 md:-translate-x-1/2 md:text-4xl text-2xl text-shadow-md [animation-duration:1.6s] motion-reduce:hidden',
        change === 'up' ? 'text-emerald-300' : 'text-rose-300',
      ]"
    >
      <CaretUpFilled v-if="change === 'up'" />
      <CaretDownFilled v-else />
    </span>
  </GlassPanel>
</template>
