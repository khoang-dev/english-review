<script setup lang="ts">
import CategoryPill from '@/components/CategoryPill.vue'
import type { FocusPoint } from '@/types/lesson'

/** A grammar or wording rule worth reading again. */
defineProps<{ rule: FocusPoint }>()
</script>

<template>
  <li class="flex flex-col gap-1.5 rounded-2xl bg-canvas p-3 sm:p-4">
    <CategoryPill :category="rule.category" class="self-start" />
    <p class="font-bold text-slate-900">{{ rule.title }}</p>
    <p class="text-sm leading-relaxed text-slate-700">{{ rule.rule }}</p>
  </li>
</template>
