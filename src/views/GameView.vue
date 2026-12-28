<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import type { Component } from 'vue'
import { useRoute } from 'vue-router'
import GamePicker from '@/components/game/GamePicker.vue'

// The game for the `?play=` query; each one (and three.js) loads when it is opened
const games: Record<string, Component> = {
  racer: defineAsyncComponent(() => import('@/components/game/racer/SunsetRacer.vue')),
  christmas: defineAsyncComponent(() => import('@/components/game/christmas/LightTheTree.vue')),
  'word-run': defineAsyncComponent(() => import('@/components/game/WordRun.vue')),
  'red-light': defineAsyncComponent(() => import('@/components/game/RedLight.vue')),
}

const route = useRoute()
const game = computed(() => games[String(route.query.play)] ?? GamePicker)
</script>

<template>
  <component :is="game" />
</template>
