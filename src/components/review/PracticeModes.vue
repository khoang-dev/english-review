<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/ui/AppCard.vue'
import { useProgress } from '@/composables/useProgress'
import { availableModes } from '@/components/practice/modes'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'

/** The ways to practise a set, as large tiles with how much of each you already know. */
const props = defineProps<{ exercises: ExerciseSet }>()

defineEmits<{ practice: [set: ExerciseSet, tab: PracticeTab] }>()

const { needsReview } = useProgress()

const tiles = computed(() =>
  availableModes(props.exercises).map((mode) => {
    const items = props.exercises[mode.tab]
    const known = items.filter((item) => !needsReview(item.id)).length
    return { ...mode, total: items.length, known }
  }),
)
</script>

<template>
  <AppCard v-if="tiles.length" title="Practise">
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <button
        v-for="tile in tiles"
        :key="tile.tab"
        type="button"
        class="flex min-h-16 min-w-0 items-center gap-2.5 rounded-2xl bg-brand-50 p-2.5 text-left transition-colors last:odd:col-span-2 hover:bg-brand-100 active:bg-brand-200 sm:last:odd:col-span-1"
        @click="$emit('practice', exercises, tile.tab)"
      >
        <span
          class="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-xl text-brand-600"
        >
          <component :is="tile.icon" />
        </span>
        <span class="flex min-w-0 flex-col">
          <span class="text-sm font-extrabold text-slate-900">{{ tile.label }}</span>
          <span
            :class="[
              'text-xs font-semibold',
              tile.known === tile.total ? 'text-emerald-700' : 'text-slate-600',
            ]"
          >
            {{ tile.known === tile.total ? 'All known' : `${tile.known}/${tile.total} known` }}
          </span>
        </span>
      </button>
    </div>
  </AppCard>
</template>
