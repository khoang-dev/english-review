<script setup lang="ts">
import { RightOutlined } from '@ant-design/icons-vue'
import { tabRoute } from '@/router/tabs'
import christmasCover from '@/assets/games/christmas.webp'
import racerCover from '@/assets/games/racer.webp'
import redLightCover from '@/assets/games/red-light.webp'
import wordRunCover from '@/assets/games/word-run.webp'

const games = [
  {
    id: 'racer',
    title: 'Sunset Racer',
    text: 'Pick a car and race from the coast into the neon city. The right word gives you nitro.',
    cover: racerCover,
  },
  {
    id: 'christmas',
    title: 'Light the Tree',
    text: 'Spell each word in baubles and light up a Christmas tree.',
    cover: christmasCover,
  },
  {
    id: 'red-light',
    title: 'Red Light, Green Light',
    text: "Run to the right word, freeze when the doll turns round. Don't get shot!",
    cover: redLightCover,
  },
  {
    id: 'word-run',
    title: 'Word Run',
    text: 'Steer the chick through the gate with the right word.',
    cover: wordRunCover,
  },
]
</script>

<template>
  <div class="flex flex-col gap-4 px-4">
    <div>
      <h1 class="text-2xl font-extrabold text-slate-900">Games</h1>
      <p class="mt-0.5 text-base text-slate-600">
        Play with your own words. Every answer counts as practice.
      </p>
    </div>
    <ul class="grid gap-4 md:grid-cols-2">
      <li v-for="game in games" :key="game.id">
        <RouterLink
          :to="tabRoute('game', { play: game.id })"
          class="group flex h-full flex-col overflow-hidden rounded-3xl bg-white"
        >
          <img
            :src="game.cover"
            alt=""
            width="960"
            height="540"
            class="aspect-video w-full object-cover"
          />
          <span class="flex grow items-center gap-3 p-4 sm:p-5">
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="text-lg font-extrabold text-slate-900">{{ game.title }}</span>
              <span class="text-sm text-slate-600">{{ game.text }}</span>
            </span>
            <span
              class="grid size-11 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition-colors group-hover:bg-brand-700"
            >
              <RightOutlined />
            </span>
          </span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
