<script setup lang="ts">
import {
  BulbFilled,
  CheckCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
} from '@ant-design/icons-vue'
import type { Component } from 'vue'
import type { Issue, IssueType } from '@/types/lesson'
import CategoryPill from './CategoryPill.vue'

defineProps<{ issues: Issue[] }>()

// antd icons set their own colour, so the Tailwind colour needs `!`
const typeConfig: Record<IssueType, { icon: Component; label: string; class: string }> = {
  error: { icon: CloseCircleFilled, label: 'Mistake', class: 'text-rose-500!' },
  warning: { icon: ExclamationCircleFilled, label: 'Watch out', class: 'text-amber-500!' },
  tip: { icon: BulbFilled, label: 'Tip', class: 'text-brand-500!' },
  correct: { icon: CheckCircleFilled, label: 'Good', class: 'text-emerald-500!' },
}
</script>

<template>
  <ul class="flex flex-col gap-4">
    <li v-for="(issue, index) in issues" :key="index" class="flex gap-3">
      <component
        :is="typeConfig[issue.type].icon"
        :aria-label="typeConfig[issue.type].label"
        :class="['mt-0.5 shrink-0 self-start text-xl', typeConfig[issue.type].class]"
      />
      <div class="flex min-w-0 flex-col gap-1.5 text-base leading-relaxed text-slate-700">
        <div v-if="issue.category || issue.phrase" class="flex flex-wrap items-center gap-2">
          <span v-if="issue.phrase" class="min-w-0 font-bold break-words text-slate-900">{{
            issue.phrase
          }}</span>
          <CategoryPill v-if="issue.category" :category="issue.category" />
        </div>
        <p>{{ issue.text }}</p>
      </div>
    </li>
  </ul>
</template>
