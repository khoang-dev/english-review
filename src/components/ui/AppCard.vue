<script setup lang="ts">
/** White card with an optional title row. Slots: `action` (right of the title) and the body. */
withDefaults(defineProps<{ title?: string; subtitle?: string; as?: string }>(), {
  title: undefined,
  subtitle: undefined,
  as: 'section',
})
</script>

<template>
  <component :is="as" class="flex min-w-0 flex-col gap-4 rounded-3xl bg-white p-4 sm:p-6">
    <div v-if="title || $slots.action" class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 v-if="title" class="text-xl font-extrabold text-slate-900">{{ title }}</h2>
        <p v-if="subtitle" class="mt-0.5 text-sm text-slate-600">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.action" class="shrink-0"><slot name="action" /></div>
    </div>
    <slot />
  </component>
</template>
