<script setup lang="ts">
import { ExportOutlined } from '@ant-design/icons-vue'

const URL = 'https://youpass.vn/'
</script>

<template>
  <div class="flex flex-col gap-3 px-4">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-2xl font-extrabold text-slate-900">YouPass</h1>
      <a
        :href="URL"
        target="_blank"
        rel="noopener noreferrer"
        class="flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-brand-700 hover:bg-brand-100 active:bg-brand-200"
      >
        Open in new tab <ExportOutlined />
      </a>
    </div>

    <!-- Fills the viewport below the top bar (and above the phone tab bar) -->
    <iframe
      :src="URL"
      title="YouPass"
      class="h-[calc(100dvh-15rem)] w-full rounded-3xl bg-white md:h-[calc(100dvh-10rem)]"
      referrerpolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
      allow="autoplay; microphone; fullscreen"
    />

    <p class="text-center text-sm text-slate-600">
      Is the page blank? Use “Open in new tab” instead.
    </p>
  </div>
</template>
