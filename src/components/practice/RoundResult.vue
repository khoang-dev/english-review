<script setup lang="ts">
import { ReloadOutlined } from '@ant-design/icons-vue'
import PracticeResult from './PracticeResult.vue'

/** Result screen with the usual two choices: retry what was missed, or do the whole set again. */
defineProps<{ score: number; total: number; missed: number; noun?: string }>()
defineEmits<{ retry: []; restart: [] }>()
</script>

<template>
  <PracticeResult :score="score" :total="total" :noun="noun">
    <a-button v-if="missed" type="primary" size="large" block @click="$emit('retry')">
      Practise the {{ missed }} you missed
    </a-button>
    <a-button
      size="large"
      block
      :type="missed ? 'default' : 'primary'"
      class="flex! items-center justify-center"
      @click="$emit('restart')"
    >
      <template #icon><ReloadOutlined /></template>
      Start over
    </a-button>
  </PracticeResult>
</template>
