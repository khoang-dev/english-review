import type { Exercise } from '@/types/exercise'

export interface ExerciseSummary {
  title: string
  detail?: string
}

/** How an exercise reads in a checklist: enough to recognise it, without giving the answer away. */
export function describeExercise(exercise: Exercise): ExerciseSummary {
  switch (exercise.kind) {
    case 'flashcard':
      // Cards made from a rule (wrong → right) note the rule; other notes can contain the answer
      return {
        title: exercise.front,
        detail: exercise.id.includes('→') ? exercise.note : undefined,
      }
    case 'quiz': {
      // Generated questions all ask the same thing; their id ends with the sentence they're about
      const source = exercise.id.split(':quiz:')[1]
      const generated = !!exercise.issues && !!source
      return { title: exercise.prompt, detail: generated ? `About ${source}` : undefined }
    }
    case 'blank':
      return {
        title: exercise.parts.map((part) => ('text' in part ? part.text : '____')).join(''),
        detail: exercise.hint && `${exercise.hintLabel ?? 'Hint'}: ${exercise.hint}`,
      }
    case 'rewrite':
      return { title: exercise.sentence.original, detail: exercise.sentence.label }
    case 'dictation':
      return {
        title: exercise.note ?? 'A sentence to type',
        detail: 'Listen and type the sentence',
      }
    case 'speaking':
      return { title: exercise.text, detail: exercise.note }
  }
}
