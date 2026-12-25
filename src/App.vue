<script setup lang="ts">
import { useSync } from '@/composables/useSync'
import AppHeader from '@/components/layout/AppHeader.vue'
import BottomTabBar from '@/components/layout/BottomTabBar.vue'
import { antTheme } from '@/theme'

useSync().startSync()
</script>

<template>
  <a-config-provider :theme="antTheme">
    <div class="min-h-dvh bg-canvas text-slate-800">
      <AppHeader />
      <main class="mx-auto max-w-5xl pt-4 pb-28 md:pt-6 md:pb-12">
        <RouterView />
      </main>
      <BottomTabBar />
    </div>
  </a-config-provider>
</template>
