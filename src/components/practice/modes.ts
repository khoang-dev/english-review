import type { Component } from 'vue'
import {
  AudioOutlined,
  CustomerServiceOutlined,
  EditOutlined,
  FormOutlined,
  QuestionCircleOutlined,
  RetweetOutlined,
} from '@ant-design/icons-vue'
import { speechSupported } from '@/composables/useSpeech'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'

export interface PracticeMode {
  tab: PracticeTab
  label: string
  /** For the switcher inside the practice drawer (scrolls sideways on a phone). */
  shortLabel: string
  icon: Component
}

/** Every kind of practice, easiest first. */
export const modes: PracticeMode[] = [
  { tab: 'flashcards', label: 'Flashcards', shortLabel: 'Cards', icon: RetweetOutlined },
  { tab: 'quiz', label: 'Quiz', shortLabel: 'Quiz', icon: QuestionCircleOutlined },
  { tab: 'blanks', label: 'Fill blanks', shortLabel: 'Blanks', icon: FormOutlined },
  { tab: 'rewrite', label: 'Rewrite', shortLabel: 'Rewrite', icon: EditOutlined },
  { tab: 'dictation', label: 'Dictation', shortLabel: 'Listen', icon: CustomerServiceOutlined },
  { tab: 'speaking', label: 'Speaking', shortLabel: 'Speak', icon: AudioOutlined },
]

/** Dictation and speaking need the browser's speech; everything else always works. */
export function canPractise(tab: PracticeTab): boolean {
  return (tab !== 'dictation' && tab !== 'speaking') || speechSupported
}

/** The kinds of practice `set` has something for (dictation and speaking also need the browser's speech). */
export function availableModes(set: ExerciseSet): PracticeMode[] {
  return modes.filter(({ tab }) => set[tab].length > 0 && canPractise(tab))
}
