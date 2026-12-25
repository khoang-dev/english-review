<script setup lang="ts">
import { RightOutlined } from '@ant-design/icons-vue'
import type { partsToRedo } from '@/data/courses'
import type { PartId } from '@/types/course'

/** Course parts that went badly enough to do again; tap one to open it. */
defineProps<{ items: ReturnType<typeof partsToRedo> }>()
defineEmits<{ open: [id: PartId] }>()
</script>

<template>
  <div class="flex flex-col gap-2">
    <h3 class="font-bold text-slate-900">To redo ({{ items.length }})</h3>
    <ul class="flex flex-col gap-2">
      <li v-for="item in items" :key="item.label">
        <button
          type="button"
          class="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-amber-50 px-3 py-2 text-left text-sm text-amber-900 transition-colors hover:bg-amber-100 active:bg-amber-100"
          @click="$emit('open', item)"
        >
          <span class="min-w-0 flex-1 font-semibold break-words">{{ item.label }}</span>
          <span class="shrink-0 font-bold">
            {{
              [item.data.score, item.data.confidence && `${item.data.confidence}/5`]
                .filter(Boolean)
                .join(' · ')
            }}
          </span>
          <RightOutlined class="shrink-0 text-xs" />
        </button>
      </li>
    </ul>
  </div>
</template>
