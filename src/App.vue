<script setup lang="ts">
import type { Component } from 'vue'
import { CalendarOutlined, FireOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { tabRoute, useTab } from '@/router/tabs'
import type { Tab } from '@/router/tabs'
import { useSync } from '@/composables/useSync'
import SyncButton from '@/components/SyncButton.vue'

const navItems: { tab: Tab; label: string; icon: Component }[] = [
  { tab: 'home', label: 'Plan', icon: FireOutlined },
  { tab: 'review', label: 'Daily review', icon: CalendarOutlined },
  // Mistakes is hidden for now; to bring it back uncomment this (and import BookOutlined), the
  // grid-cols-3 below, and its lines in src/router/tabs.ts, index.ts and src/views/TabView.vue
  // { tab: 'mistakes', label: 'Mistakes', icon: BookOutlined },
]

const { startSync, syncKey } = useSync()
startSync()

// RouterLink's isActive ignores the query, so compare the tab ourselves
const currentTab = useTab()

/** Reload the current URL so the latest deployed code is loaded. */
function reload() {
  window.location.reload()
}
</script>

<template>
  <a-config-provider
    :theme="{ token: { colorPrimary: '#4f46e5', borderRadius: 10, fontSize: 15 } }"
  >
    <div class="min-h-dvh bg-slate-50 text-slate-800">
      <header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div class="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
          <RouterLink
            :to="tabRoute('home')"
            class="flex h-11 items-center gap-2 font-semibold text-slate-900"
          >
            <span
              class="grid size-8 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white"
            >
              ER
            </span>
            English Review
          </RouterLink>

          <div class="flex items-center gap-1">
            <nav class="hidden items-center gap-1 md:flex">
              <RouterLink
                v-for="item in navItems"
                :key="item.tab"
                v-slot="{ href, navigate }"
                :to="tabRoute(item.tab)"
                custom
              >
                <a
                  :href="href"
                  :class="[
                    'flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
                    currentTab === item.tab
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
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
                'grid size-11 place-items-center rounded-lg text-lg transition-colors active:bg-slate-200',
                currentTab === 'add'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              ]"
            >
              <PlusOutlined />
            </RouterLink>

            <SyncButton />

            <button
              type="button"
              aria-label="Reload to get the latest version"
              title="Reload"
              class="grid size-11 place-items-center rounded-lg text-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200"
              @click="reload"
            >
              <ReloadOutlined />
            </button>
          </div>
        </div>
      </header>

      <main class="mx-auto max-w-5xl pt-4 pb-28 md:pt-6 md:pb-12">
        <RouterView />
      </main>

      <!-- Mobile bottom tab bar -->
      <nav
        class="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <!-- One column per nav item (grid-cols-3 with Mistakes back) -->
        <div class="grid grid-cols-2">
          <RouterLink
            v-for="item in navItems"
            :key="item.tab"
            v-slot="{ href, navigate }"
            :to="tabRoute(item.tab)"
            custom
          >
            <a
              :href="href"
              :class="[
                'flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium',
                currentTab === item.tab ? 'text-indigo-600' : 'text-slate-500',
              ]"
              @click="navigate"
            >
              <component :is="item.icon" class="text-xl" />
              {{ item.label }}
            </a>
          </RouterLink>
        </div>
      </nav>
    </div>
  </a-config-provider>
</template>
