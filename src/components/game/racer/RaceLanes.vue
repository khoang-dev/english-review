<script setup lang="ts">
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  CheckOutlined,
  CloseOutlined,
} from '@ant-design/icons-vue'
import type { GameRound } from '@/game/rounds'

/** One big button per lane with its word; a small car stands on the lane you drive in. */
const props = defineProps<{ round: GameRound | undefined; lane: number; chosen: number | null }>()
defineEmits<{ choose: [lane: number] }>()

const lanes = [
  {
    name: 'Left lane',
    icon: ArrowLeftOutlined,
    idle: 'bg-dusk-950/80 text-lane-cyan ring-lane-cyan/40',
    here: 'bg-lane-cyan text-dusk-950 ring-white',
  },
  {
    name: 'Middle lane',
    icon: ArrowUpOutlined,
    idle: 'bg-dusk-950/80 text-lane-amber ring-lane-amber/40',
    here: 'bg-lane-amber text-dusk-950 ring-white',
  },
  {
    name: 'Right lane',
    icon: ArrowRightOutlined,
    idle: 'bg-dusk-950/80 text-lane-magenta ring-lane-magenta/40',
    here: 'bg-lane-magenta text-dusk-950 ring-white',
  },
]
/** One, two or three times the width of a button and the gap after it. */
const markerPlace = [
  'translate-x-0',
  'translate-x-[calc(100%+0.375rem)]',
  'translate-x-[calc(200%+0.75rem)]',
]

function tone(i: number) {
  const lane = lanes[i]!
  if (!props.round || props.chosen === null) return i === props.lane ? lane.here : lane.idle
  if (i === props.round.answer) return 'bg-emerald-400 text-dusk-950 ring-white'
  if (i === props.chosen) return 'bg-rose-600 text-white ring-white'
  return 'bg-dusk-950/60 text-dusk-200 ring-white/15'
}

/** The longest word decides: m and w are wide. Sizes follow the width of the button. */
function size(option: string) {
  const widths = option
    .split(/[ -]/)
    .map((word) => word.length + (word.match(/[mw]/g)?.length ?? 0) / 2)
  const longest = Math.max(...widths)
  if (longest <= 9) return 'text-[length:min(1.25rem,17cqi)]'
  if (longest <= 11.5) return 'text-[length:min(1.25rem,15cqi)]'
  if (longest <= 13) return 'text-[length:min(1.25rem,13.8cqi)]'
  return 'text-[length:min(1.25rem,12.5cqi)] tracking-tight'
}
</script>

<template>
  <div class="relative">
    <div class="grid grid-cols-3 gap-1.5" role="group" aria-label="Lanes">
      <!-- Steers as soon as the finger is down. A click without a pointer comes from the keyboard;
           the others are the end of a tap that has already counted -->
      <button
        v-for="(item, i) in lanes"
        :key="item.name"
        type="button"
        :aria-label="round ? undefined : item.name"
        :aria-pressed="i === lane"
        :aria-disabled="chosen !== null"
        :class="[
          'pointer-events-auto relative @container h-16 min-w-0 touch-manipulation rounded-2xl ring-2 transition-colors duration-150 ring-inset active:brightness-125 md:h-18',
          tone(i),
        ]"
        @pointerdown.left="$emit('choose', i)"
        @click="$event.detail === 0 && $emit('choose', i)"
      >
        <span
          v-if="round"
          :key="round.id"
          :class="[
            'block animate-pop px-1 md:px-3 leading-[1.15] font-extrabold break-words motion-reduce:animate-none',
            size(round.options[i] ?? ''),
          ]"
        >
          {{ round.options[i] }}
        </span>
        <component :is="item.icon" v-else class="text-xl" />
        <span
          v-if="round && chosen !== null && (i === round.answer || i === chosen)"
          :class="[
            'absolute -top-2 right-1 grid size-6 animate-pop place-items-center rounded-full bg-white text-sm motion-reduce:animate-none',
            i === round.answer ? 'text-emerald-700' : 'text-rose-600',
          ]"
        >
          <CheckOutlined v-if="i === round.answer" aria-label="Right" />
          <CloseOutlined v-else aria-label="Wrong" />
        </span>
      </button>
    </div>
    <!-- The car: slides from lane to lane on the upper edge of the buttons -->
    <div
      :class="[
        'pointer-events-none absolute -top-3 left-0 grid w-[calc((100%-0.75rem)/3)] place-items-center transition-transform duration-300 ease-out motion-reduce:transition-none',
        markerPlace[lane],
      ]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 30 20" class="w-8 drop-shadow-md">
        <rect x="2.5" y="13" width="5.5" height="6" rx="1.5" class="fill-dusk-950" />
        <rect x="22" y="13" width="5.5" height="6" rx="1.5" class="fill-dusk-950" />
        <path
          d="M8.4 1.5h13.2a2 2 0 0 1 1.8 1.2L25.4 7.5c2 .4 3.1 1.6 3.1 3.5v3a2.5 2.5 0 0 1-2.5 2.5H4A2.5 2.5 0 0 1 1.5 14v-3c0-1.9 1.1-3.1 3.1-3.5L6.6 2.7A2 2 0 0 1 8.4 1.5Z"
          class="fill-white stroke-dusk-950"
          stroke-width="1"
        />
        <path d="M9 3.5h12l1.6 4H7.4Z" class="fill-dusk-950" />
        <rect x="3.5" y="9.8" width="6" height="2.2" rx="1" class="fill-rose-600" />
        <rect x="20.5" y="9.8" width="6" height="2.2" rx="1" class="fill-rose-600" />
      </svg>
    </div>
  </div>
</template>
