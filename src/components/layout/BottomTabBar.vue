<script setup lang="ts">
import { tabRoute, useTab } from '@/router/tabs'
import { navItems } from './navItems'

const currentTab = useTab()
</script>

<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-30 rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px] shadow-brand-900/8 md:hidden"
    aria-label="Main"
  >
    <div class="flex">
      <RouterLink
        v-for="item in navItems"
        :key="item.tab"
        v-slot="{ href, navigate }"
        :to="tabRoute(item.tab)"
        custom
      >
        <a
          :href="href"
          :aria-current="currentTab === item.tab ? 'page' : undefined"
          :class="[
            'flex h-17 flex-1 flex-col items-center justify-center gap-1 text-xs font-bold',
            currentTab === item.tab ? 'text-brand-700' : 'text-slate-600',
          ]"
          @click="navigate"
        >
          <span
            :class="[
              'grid h-8 w-14 place-items-center rounded-full text-xl transition-colors',
              currentTab === item.tab && 'bg-brand-100',
            ]"
          >
            <component :is="item.icon" />
          </span>
          {{ item.label }}
        </a>
      </RouterLink>
    </div>
  </nav>
</template>
