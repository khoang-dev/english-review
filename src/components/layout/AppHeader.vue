<script setup lang="ts">
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { tabRoute, useTab } from '@/router/tabs'
import { useSync } from '@/composables/useSync'
import SyncButton from '@/components/SyncButton.vue'
import { navItems } from './navItems'

const { syncKey } = useSync()

// RouterLink's isActive ignores the query, so compare the tab ourselves
const currentTab = useTab()

/** Reload the current URL so the latest deployed code is loaded. */
function reload() {
  window.location.reload()
}
</script>

<template>
  <header class="sticky top-0 z-30 bg-canvas/90 backdrop-blur-md">
    <div class="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
      <RouterLink
        :to="tabRoute('home')"
        class="flex h-11 items-center gap-2 text-base font-extrabold whitespace-nowrap text-slate-900 sm:text-lg"
      >
        <!-- Speech bubble mark -->
        <span
          class="grid size-9 place-items-center rounded-2xl rounded-bl-sm bg-sun-400 text-base font-black text-sun-900"
          aria-hidden="true"
        >
          E
        </span>
        English Review
      </RouterLink>

      <div class="flex items-center gap-1">
        <nav class="hidden items-center gap-1 md:flex" aria-label="Main">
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
                'flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors',
                currentTab === item.tab
                  ? 'bg-brand-100 text-brand-700'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900',
              ]"
              @click="navigate"
            >
              <component :is="item.icon" />
              {{ item.label }}
            </a>
          </RouterLink>
        </nav>

        <!-- Adding needs the server (Claude drafts, saved content), so only with a sync key -->
        <RouterLink
          v-if="syncKey"
          :to="tabRoute('add')"
          aria-label="Add writing or words with Claude"
          title="Add with Claude"
          :class="[
            'grid size-11 place-items-center rounded-full text-lg transition-colors active:bg-brand-100',
            currentTab === 'add'
              ? 'bg-brand-100 text-brand-700'
              : 'text-slate-600 hover:bg-white hover:text-slate-900',
          ]"
        >
          <PlusOutlined />
        </RouterLink>

        <SyncButton />

        <button
          type="button"
          aria-label="Reload to get the latest version"
          title="Reload"
          class="grid size-11 place-items-center rounded-full text-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 active:bg-brand-100"
          @click="reload"
        >
          <ReloadOutlined />
        </button>
      </div>
    </div>
  </header>
</template>
