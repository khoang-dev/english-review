<script setup lang="ts">
import { CheckOutlined, CloseOutlined } from '@ant-design/icons-vue'
import SpeakButton from '@/components/SpeakButton.vue'

/** Phrases to remember: what was written, and the better version to listen to. */
defineProps<{ phrases: { id: string; front: string; back: string }[] }>()
</script>

<template>
  <ul class="flex flex-col divide-y divide-slate-100">
    <li v-for="phrase in phrases" :key="phrase.id" class="flex items-center gap-2 py-2.5">
      <div class="flex min-w-0 flex-1 flex-col gap-1 text-sm">
        <p class="flex items-start gap-2 text-slate-600">
          <CloseOutlined class="mt-1 shrink-0 text-xs text-rose-500!" aria-label="Wrong" />
          <span class="min-w-0 break-words">{{ phrase.front }}</span>
        </p>
        <p class="flex items-start gap-2 font-bold text-emerald-800">
          <CheckOutlined class="mt-1 shrink-0 text-xs" aria-label="Right" />
          <span class="min-w-0 break-words">{{ phrase.back }}</span>
        </p>
      </div>
      <SpeakButton :text="phrase.back" tone="emerald" />
    </li>
  </ul>
</template>
