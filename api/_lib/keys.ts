/** Redis keys of the values the functions in api/ keep (one JSON value each). */
export const KEYS = {
  progress: 'english-review:progress:v1',
  courses: 'english-review:courses:v1',
  content: 'english-review:content:v1',
} as const
