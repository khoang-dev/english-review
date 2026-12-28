<script setup lang="ts">
import { LeftOutlined } from '@ant-design/icons-vue'
import { tabRoute } from '@/router/tabs'

/**
 * The screen of a 3D game. Slots: `scene` (the canvas), `play` (over the scene while playing)
 * and `menu` (centred card before and after a game).
 */
defineProps<{ playing: boolean; paused: boolean; unsupported: boolean }>()
defineEmits<{ resume: []; restart: [] }>()
</script>

<template>
  <div class="px-4">
    <!-- Fills the screen between the top bar and the phone tab bar -->
    <div
      class="relative h-[calc(100dvh-11.5rem)] min-h-112 overflow-hidden rounded-3xl bg-brand-100 select-none md:h-[calc(100dvh-8rem)]"
    >
      <slot name="scene" />

      <div
        v-if="unsupported"
        class="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p class="text-base text-slate-700">
          This browser can't show 3D graphics, so the game won't run here.
        </p>
        <RouterLink
          :to="tabRoute('review')"
          class="flex min-h-11 items-center rounded-xl bg-brand-600 px-5 font-bold text-white hover:text-white"
        >
          Go to daily review
        </RouterLink>
      </div>

      <template v-else-if="playing">
        <slot name="play" />
        <div
          v-if="paused"
          class="absolute inset-0 grid place-items-center bg-brand-900/50 p-4"
          role="dialog"
          aria-label="Paused"
        >
          <div class="flex w-full max-w-xs flex-col gap-3 rounded-3xl bg-white p-5 text-center">
            <h2 class="text-xl font-extrabold text-slate-900">Paused</h2>
            <a-button type="primary" size="large" block @click="$emit('resume')">
              Keep playing
            </a-button>
            <a-button size="large" block @click="$emit('restart')">Start over</a-button>
            <RouterLink
              :to="tabRoute('game')"
              class="flex min-h-11 items-center justify-center font-bold text-brand-700"
            >
              All games
            </RouterLink>
          </div>
        </div>
      </template>

      <!-- The scene stays touchable beside the menu -->
      <div v-else class="pointer-events-none absolute inset-0 flex flex-col gap-2 p-3 sm:p-4">
        <RouterLink
          :to="tabRoute('game')"
          class="pointer-events-auto flex h-11 shrink-0 items-center gap-1.5 self-start rounded-full bg-white px-4 text-sm font-bold text-slate-900 active:bg-brand-100"
        >
          <LeftOutlined class="text-xs" /> All games
        </RouterLink>
        <!-- Height of the link again at the bottom, when there is room, to centre the card -->
        <div class="grid min-h-0 flex-1 place-items-center sm:pb-13"><slot name="menu" /></div>
      </div>
    </div>
  </div>
</template>
