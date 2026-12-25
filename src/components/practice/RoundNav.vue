<script setup lang="ts">
import { LeftOutlined, RightOutlined } from '@ant-design/icons-vue'

/** Quiet links to move through a round without answering. */
defineProps<{ canGoBack: boolean; canSkip: boolean }>()
defineEmits<{ previous: []; skip: [] }>()

const linkClass =
  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-slate-600 hover:text-brand-700 active:bg-brand-50'
</script>

<template>
  <div v-if="canGoBack || canSkip" class="-mx-2 -my-2 flex justify-between">
    <button v-if="canGoBack" type="button" :class="linkClass" @click="$emit('previous')">
      <LeftOutlined class="text-xs" /> Previous
    </button>
    <button v-if="canSkip" type="button" :class="[linkClass, 'ml-auto']" @click="$emit('skip')">
      Skip <RightOutlined class="text-xs" />
    </button>
  </div>
</template>
