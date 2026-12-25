<script setup lang="ts">
import { CheckOutlined, CloseOutlined } from '@ant-design/icons-vue'
import AppCard from '@/components/ui/AppCard.vue'
import CategoryPill from '../CategoryPill.vue'
import SpeakButton from '../SpeakButton.vue'
import type { FocusPoint } from '@/types/lesson'

/** One grammar rule with its wrong → right examples. */
defineProps<{ rule: FocusPoint }>()
</script>

<template>
  <AppCard as="article">
    <div class="flex flex-col items-start gap-2">
      <CategoryPill :category="rule.category" />
      <h3 class="text-lg leading-snug font-extrabold text-slate-900">{{ rule.title }}</h3>
      <p class="text-base leading-relaxed text-slate-700">{{ rule.rule }}</p>
    </div>
    <ul class="mt-auto flex flex-col gap-2">
      <li
        v-for="(example, i) in rule.examples"
        :key="i"
        class="flex items-center gap-2 rounded-2xl bg-canvas py-2.5 pr-1.5 pl-4"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-1 text-base break-words">
          <p class="flex items-baseline gap-2 text-rose-700">
            <CloseOutlined class="shrink-0 text-xs" aria-label="Wrong" />
            <span class="min-w-0 line-through decoration-rose-300">{{ example.wrong }}</span>
          </p>
          <p class="flex items-baseline gap-2 font-bold text-emerald-800">
            <CheckOutlined class="shrink-0 text-xs" aria-label="Right" />
            <span class="min-w-0">{{ example.right }}</span>
          </p>
        </div>
        <SpeakButton :text="example.right" tone="emerald" />
      </li>
    </ul>
  </AppCard>
</template>
