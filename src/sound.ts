/**
 * Generated notification tones via the Web Audio API — no audio assets, no CDN.
 *
 * Browsers only let an AudioContext start (or resume) after a user gesture, so
 * the context is created lazily and `installAudioUnlock()` resumes it on the
 * first pointer/key interaction anywhere in the app. Every function here is
 * safe to call anywhere: nothing throws, and a blocked/suspended context just
 * means silence until the user interacts (the UI offers an "Enable sound"
 * button in that case — see `audioReady()`).
 *
 * Muting is persisted in localStorage (`manzilflow.soundMuted`) and also
 * silences vibration: muted means "don't alert me", not just "no beep".
 */

export type SoundKind =
  | 'newRequest'
  | 'assigned'
  | 'success'
  | 'error'
  | 'pickup'
  | 'delivered'
  | 'cancelled'
  | 'statusChange'

const MUTE_KEY = 'manzilflow.soundMuted'
const MUTE_EVENT = 'manzilflow:sound-muted-changed'

let context: AudioContext | null = null
let unlockInstalled = false

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

let muted = readMuted()

export function isSoundMuted(): boolean {
  return muted
}

export function setSoundMuted(next: boolean): void {
  muted = next
  try {
    localStorage.setItem(MUTE_KEY, next ? '1' : '0')
  } catch {
    // Preference just won't survive a reload; the in-memory flag still applies.
  }
  try {
    window.dispatchEvent(new CustomEvent<boolean>(MUTE_EVENT, { detail: next }))
  } catch {
    // Non-browser environment; nothing to notify.
  }
}

/** Subscribe to mute changes (this tab or another). Returns an unsubscribe fn. */
export function subscribeSoundMuted(listener: (muted: boolean) => void): () => void {
  const onEvent = (event: Event) => listener((event as CustomEvent<boolean>).detail)
  const onStorage = (event: StorageEvent) => {
    if (event.key === MUTE_KEY) {
      muted = event.newValue === '1'
      listener(muted)
    }
  }
  window.addEventListener(MUTE_EVENT, onEvent)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(MUTE_EVENT, onEvent)
    window.removeEventListener('storage', onStorage)
  }
}

function ensureContext(): AudioContext | null {
  if (context) return context
  try {
    const Ctor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    context = new Ctor()
    return context
  } catch {
    return null
  }
}

/** True when a tone played right now would actually be heard. */
export function audioReady(): boolean {
  return context !== null && context.state === 'running'
}

/**
 * Create/resume the AudioContext. Call from a user gesture (click/keypress);
 * outside one the browser keeps it suspended and this resolves false.
 */
export async function unlockAudio(): Promise<boolean> {
  const ctx = ensureContext()
  if (!ctx) return false
  try {
    if (ctx.state !== 'running') await ctx.resume()
  } catch {
    return false
  }
  return ctx.state === 'running'
}

/**
 * Unlock audio on the first pointer/key interaction, and keep trying on later
 * interactions in case the context gets suspended again (e.g. after the tab
 * was backgrounded on some mobile browsers). Idempotent; returns a cleanup fn.
 */
export function installAudioUnlock(): () => void {
  if (unlockInstalled || typeof window === 'undefined') return () => undefined
  unlockInstalled = true
  const tryUnlock = () => {
    if (!audioReady()) void unlockAudio()
  }
  window.addEventListener('pointerdown', tryUnlock, { capture: true, passive: true })
  window.addEventListener('keydown', tryUnlock, { capture: true })
  return () => {
    unlockInstalled = false
    window.removeEventListener('pointerdown', tryUnlock, { capture: true })
    window.removeEventListener('keydown', tryUnlock, { capture: true })
  }
}

export function vibrate(pattern: number | number[]): void {
  if (muted) return
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Vibration is best-effort (unsupported on iOS Safari / desktop).
  }
}

type Note = { freq: number; at: number; length: number; type?: OscillatorType; gain?: number }

const TONES: Record<SoundKind, { notes: Note[]; vibration?: number[] }> = {
  // Urgent two-tone attention chime; callers repeat it while a request waits.
  newRequest: {
    notes: [
      { freq: 880, at: 0, length: 0.16, type: 'triangle', gain: 0.22 },
      { freq: 1174.66, at: 0.18, length: 0.16, type: 'triangle', gain: 0.22 },
      { freq: 880, at: 0.36, length: 0.16, type: 'triangle', gain: 0.22 },
      { freq: 1174.66, at: 0.54, length: 0.28, type: 'triangle', gain: 0.22 },
    ],
    vibration: [250, 120, 250, 120, 400],
  },
  assigned: {
    notes: [
      { freq: 659.25, at: 0, length: 0.15, type: 'triangle', gain: 0.2 },
      { freq: 880, at: 0.16, length: 0.15, type: 'triangle', gain: 0.2 },
      { freq: 1174.66, at: 0.32, length: 0.3, type: 'triangle', gain: 0.2 },
    ],
    vibration: [200, 100, 200],
  },
  success: {
    notes: [
      { freq: 659.25, at: 0, length: 0.12 },
      { freq: 880, at: 0.11, length: 0.12 },
      { freq: 987.77, at: 0.22, length: 0.22 },
    ],
  },
  error: {
    notes: [
      { freq: 220, at: 0, length: 0.16, type: 'square', gain: 0.08 },
      { freq: 185, at: 0.17, length: 0.26, type: 'square', gain: 0.08 },
    ],
    vibration: [150],
  },
  pickup: {
    notes: [
      { freq: 523.25, at: 0, length: 0.13 },
      { freq: 783.99, at: 0.12, length: 0.24 },
    ],
  },
  delivered: {
    notes: [
      { freq: 783.99, at: 0, length: 0.12 },
      { freq: 987.77, at: 0.11, length: 0.12 },
      { freq: 1174.66, at: 0.22, length: 0.12 },
      { freq: 1567.98, at: 0.33, length: 0.32 },
    ],
    vibration: [120, 80, 200],
  },
  cancelled: {
    notes: [
      { freq: 440, at: 0, length: 0.16, type: 'triangle', gain: 0.14 },
      { freq: 329.63, at: 0.16, length: 0.16, type: 'triangle', gain: 0.14 },
      { freq: 261.63, at: 0.32, length: 0.32, type: 'triangle', gain: 0.14 },
    ],
    vibration: [200, 100, 200],
  },
  statusChange: {
    notes: [
      { freq: 880, at: 0, length: 0.11, gain: 0.1 },
      { freq: 1174.66, at: 0.12, length: 0.2, gain: 0.1 },
    ],
  },
}

/** Play a generated tone (and vibrate where defined). Never throws. */
export function playSound(kind: SoundKind): void {
  if (muted) return
  const tone = TONES[kind]
  if (tone.vibration) vibrate(tone.vibration)
  const ctx = ensureContext()
  if (!ctx) return
  try {
    if (ctx.state !== 'running') {
      // Without a recent user gesture this stays suspended and we stay silent;
      // the next pointer/key interaction unlocks via installAudioUnlock().
      void ctx.resume().catch(() => undefined)
      if ((ctx.state as string) !== 'running') return
    }
    const start = ctx.currentTime + 0.01
    for (const note of tone.notes) {
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = note.type ?? 'sine'
      oscillator.frequency.value = note.freq
      const at = start + note.at
      const peak = note.gain ?? 0.14
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + note.length)
      oscillator.connect(gain).connect(ctx.destination)
      oscillator.start(at)
      oscillator.stop(at + note.length + 0.05)
    }
  } catch {
    // Audio is decoration on top of the visual alert; never break the flow.
  }
}
