import type { Component } from 'vue'
import { CalendarOutlined, HomeOutlined, RocketOutlined } from '@ant-design/icons-vue'
import type { Tab } from '@/router/tabs'

/** Main navigation, shared by the header links and the phone tab bar. */
export const navItems: { tab: Tab; label: string; icon: Component }[] = [
  { tab: 'home', label: 'Plan', icon: HomeOutlined },
  { tab: 'review', label: 'Daily review', icon: CalendarOutlined },
  { tab: 'game', label: 'Game', icon: RocketOutlined },
  // Mistakes is hidden for now; to bring it back uncomment this (and import BookOutlined) and its
  // lines in src/router/tabs.ts, index.ts and src/views/TabView.vue
  // { tab: 'mistakes', label: 'Mistakes', icon: BookOutlined },
]
