<script setup lang="ts">
import { CheckCircleFilled } from '@ant-design/icons-vue'
import AppCard from '@/components/ui/AppCard.vue'

defineProps<{ items: string[] }>()
</script>

<template>
  <AppCard v-if="items.length" title="What you did well">
    <ul class="flex flex-col gap-2.5">
      <li v-for="item in items" :key="item" class="flex items-start gap-3 text-base text-slate-800">
        <CheckCircleFilled class="mt-0.5 text-xl text-emerald-500!" />
        <span class="min-w-0">{{ item }}</span>
      </li>
    </ul>
  </AppCard>
</template>
