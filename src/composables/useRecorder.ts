import { onBeforeUnmount, ref } from 'vue'

/** Longer than any sentence; stops a recording that was forgotten. */
const MAX_MS = 30_000

export type RecorderState = 'idle' | 'starting' | 'recording' | 'failed'

/**
 * Record your own voice. The recording stays in this page's memory: it is never uploaded or
 * saved, and it is gone when you go on.
 */
export function useRecorder() {
  const state = ref<RecorderState>('idle')
  /** Object URL of the last recording. */
  const url = ref<string>()

  let recorder: MediaRecorder | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Changes when a recording is dropped, so one still starting or stopping is ignored. */
  let run = 0

  /** Drop the recording, also one still being made. */
  function clear() {
    run++
    if (recorder?.state === 'recording') recorder.stop()
    state.value = state.value === 'failed' ? 'failed' : 'idle'
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = undefined
  }

  async function start() {
    if (state.value === 'starting' || state.value === 'recording') return
    clear()
    const mine = run
    state.value = 'starting'
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      // Gone on to the next exercise while the browser asked for permission
      if (mine !== run) return release(stream)
      const source = stream
      const chunks: Blob[] = []
      const current = new MediaRecorder(source)
      current.ondataavailable = ({ data }) => chunks.push(data)
      current.onstop = () => {
        release(source)
        if (mine !== run) return
        clearTimeout(timer)
        url.value = URL.createObjectURL(new Blob(chunks, { type: current.mimeType }))
        state.value = 'idle'
      }
      current.start()
      recorder = current
      state.value = 'recording'
      clearTimeout(timer)
      timer = setTimeout(stop, MAX_MS)
    } catch {
      // No microphone, permission denied, or no support
      if (stream) release(stream)
      if (mine === run) state.value = 'failed'
    }
  }

  function release(stream: MediaStream) {
    stream.getTracks().forEach((track) => track.stop())
  }

  function stop() {
    if (recorder?.state === 'recording') recorder.stop()
  }

  onBeforeUnmount(clear)

  return { state, url, start, stop, clear }
}
