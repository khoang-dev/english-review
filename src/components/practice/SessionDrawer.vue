<script setup lang="ts">
import { useMediaQuery } from '@/composables/useMediaQuery'
import SessionPlayer from './SessionPlayer.vue'
import type { Exercise } from '@/types/exercise'

defineProps<{ exercises: Exercise[] }>()

const open = defineModel<boolean>('open', { required: true })

const isDesktop = useMediaQuery('(min-width: 768px)')
</script>

<template>
  <a-drawer
    :open="open"
    :placement="isDesktop ? 'right' : 'bottom'"
    :width="520"
    height="92%"
    title="Today's session"
    destroy-on-close
    @close="open = false"
  >
    <SessionPlayer :exercises="exercises" @close="open = false" />
  </a-drawer>
</template>
