<script setup lang="ts">
import { CompassOutlined } from '@ant-design/icons-vue'
import { reviewRoute, tabRoute } from '@/router/tabs'
import AppCard from '@/components/ui/AppCard.vue'
</script>

<template>
  <div class="mx-auto w-full max-w-3xl px-4">
    <AppCard>
      <div class="flex flex-col items-center gap-4 py-10 text-center">
        <span
          class="grid size-20 place-items-center rounded-full bg-brand-100 text-4xl text-brand-700"
          aria-hidden="true"
        >
          <CompassOutlined />
        </span>
        <div class="flex max-w-sm flex-col gap-1.5">
          <h1 class="text-2xl font-extrabold text-slate-900">We can't find that page</h1>
          <p class="text-base text-slate-600">
            The link may be old or mistyped. Your progress is safe.
          </p>
        </div>
        <div class="flex w-full max-w-xs flex-col gap-2">
          <RouterLink :to="reviewRoute()">
            <a-button type="primary" size="large" block>Go to today's review</a-button>
          </RouterLink>
          <RouterLink :to="tabRoute('home')">
            <a-button size="large" block>Open my plan</a-button>
          </RouterLink>
        </div>
      </div>
    </AppCard>
  </div>
</template>
