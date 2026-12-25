<script setup lang="ts">
import { computed } from 'vue'
import { BulbOutlined, StarFilled } from '@ant-design/icons-vue'
import { TRIES } from '@/game/christmas/useChristmas'
import type { LetterTile } from '@/game/christmas/useChristmas'

/** The letters to pick from and the word they make. */
const props = defineProps<{
  letters: string[]
  filled: number
  tiles: LetterTile[]
  triesLeft: number
  wrongTile: number | null
  /** The word is done; the tiles can't be pressed any more. */
  solved: boolean
}>()
defineEmits<{ press: [tile: LetterTile]; hint: [] }>()

/** Tile width for two rows. */
const widths: Record<number, string> = {
  3: 'w-[calc((100%-0.75rem)/3)]',
  4: 'w-[calc((100%-1.125rem)/4)]',
  5: 'w-[calc((100%-1.5rem)/5)]',
  6: 'w-[calc((100%-1.875rem)/6)]',
}
const widthClass = computed(() => widths[Math.min(6, Math.ceil(props.tiles.length / 2))])
</script>

<template>
  <div
    class="flex flex-col gap-3 rounded-3xl bg-night-900/80 p-3 ring-1 ring-white/15 backdrop-blur-md sm:p-4"
  >
    <div class="flex items-center justify-between gap-2">
      <span
        class="flex w-14 gap-0.5 text-base"
        role="img"
        :aria-label="`${triesLeft} of ${TRIES} tries left`"
      >
        <StarFilled
          v-for="n in TRIES"
          :key="n"
          :class="n <= triesLeft ? 'text-sun-300!' : 'text-night-700!'"
        />
      </span>
      <p
        class="flex min-w-0 justify-center gap-1"
        :aria-label="`${letters.slice(0, filled).join('')}, ${letters.length - filled} letters to go`"
      >
        <span
          v-for="(letter, i) in letters"
          :key="i"
          :class="[
            'grid h-8 w-4.5 place-items-center border-b-2 text-xl font-extrabold uppercase transition-colors sm:w-7 sm:text-2xl',
            i < filled ? 'border-transparent text-snow' : 'border-night-200/50 text-transparent',
            i === filled && 'border-sun-300!',
          ]"
          >{{ i < filled ? letter : '' }}</span
        >
      </p>
      <button
        type="button"
        class="flex h-11 w-14 items-center justify-end gap-1 text-sm font-bold text-sun-200 active:text-white disabled:opacity-40"
        :disabled="solved"
        aria-label="Hint: place the next letter for one star"
        @click="$emit('hint')"
      >
        <BulbOutlined class="text-base" /> Hint
      </button>
    </div>

    <div class="mx-auto flex w-full max-w-md flex-wrap justify-center gap-1.5">
      <button
        v-for="tile in tiles"
        :key="tile.id"
        type="button"
        :data-tile="tile.id"
        :disabled="tile.used || solved"
        :class="[
          widthClass,
          'h-11 touch-manipulation rounded-xl border-b-4 text-xl font-black uppercase transition sm:h-12',
          tile.used
            ? 'border-transparent bg-white/5 text-transparent'
            : tile.id === wrongTile
              ? 'animate-shake border-berry-700 bg-berry-600 text-white'
              : 'border-sun-200 bg-snow text-berry-700 hover:bg-white active:translate-y-0.5 active:border-b-2',
          solved && !tile.used && 'opacity-30',
        ]"
        @click="$emit('press', tile)"
      >
        {{ tile.letter }}
      </button>
    </div>
  </div>
</template>
