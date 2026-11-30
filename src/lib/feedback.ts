/**
 * Sound, vibration and screen wake lock. All are best effort and
 * feature-detected: iOS Safari has no Vibration API, and audio needs a
 * user gesture before it can play (unlockAudio is called on taps).
 */

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      ctx = new Ctor()
    }
    return ctx
  } catch {
    return null
  }
}

/**
 * iOS can leave the context reporting "running" after the app returns from
 * the background while producing no sound (seen on iOS 18.7, 27/11/2026).
 * So on every return the old context is closed and the next tap creates a
 * fresh one. The state at return is kept for the device check.
 */
let stateAtReturn: string | null = null

export function resetAudio(): void {
  const old = ctx
  ctx = null
  if (old) void old.close().catch(() => {})
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !ctx) return
    stateAtReturn = ctx.state
    resetAudio()
  })
}

/** Audio state found on the last return from the background, before the reset. */
export function audioStateAtReturn(): string | null {
  return stateAtReturn
}

/**
 * Starts or revives the audio context. Must run inside a user gesture on iOS.
 * iOS also leaves the context "interrupted" (not only "suspended") after the
 * app was in the background or a call came in, so resume on any non-running
 * state. Creating the context lazily here keeps the first tap as the unlock.
 * The same tap also unlocks the backup <audio> element (see primeBackup).
 */
export function unlockAudio(): void {
  const a = audio()
  if (a && a.state !== 'running') void a.resume().catch(() => {})
  primeBackup()
}

// ---------- Backup sound: an <audio> element ----------
//
// Rest-end bug (30/11/2026, iPhone, iOS 18.7): when the rest ended the tones
// were not heard, and played only when the user tapped "X". The tones were
// queued on a context that was not running (it was closed on return from the
// background and recreated outside a tap, or iOS had suspended it), and the
// tap on "X" resumed it. Now the tones are never queued on a stopped context:
// if Web Audio is not running at the end of the rest, this element plays the
// same tones instead. iOS lets an element play later without a tap once it
// has played inside a tap, so every tap primes it (muted, then paused).

let backup: HTMLAudioElement | null = null
let backupPrimed = false

/** The two rest-end tones as a small WAV file, built once in memory. */
function toneWavUrl(): string {
  const rate = 22050
  const tones = [
    { at: 0, freq: 880 },
    { at: 0.22, freq: 1175 },
  ]
  const total = Math.ceil(rate * 0.5)
  const data = new Int16Array(total)
  for (const { at, freq } of tones) {
    const from = Math.floor(at * rate)
    const len = Math.floor(0.18 * rate)
    for (let i = 0; i < len && from + i < total; i++) {
      const t = i / rate
      // Same shape as the Web Audio tones: fast attack, soft decay.
      const env = Math.min(1, t / 0.02) * Math.exp(-t * 18)
      data[from + i] += Math.round(Math.sin(2 * Math.PI * freq * t) * env * 0.35 * 32767)
    }
  }
  const buf = new ArrayBuffer(44 + data.byteLength)
  const v = new DataView(buf)
  const str = (o: number, x: string) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + data.byteLength, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, data.byteLength, true)
  new Int16Array(buf, 44).set(data)
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}

function backupElement(): HTMLAudioElement | null {
  try {
    if (!backup) {
      if (typeof Audio === 'undefined' || typeof URL.createObjectURL !== 'function') return null
      backup = new Audio(toneWavUrl())
      backup.preload = 'auto'
    }
    return backup
  } catch {
    return null
  }
}

/** Plays the element muted inside a tap so it may play later without one. */
function primeBackup(): void {
  if (backupPrimed) return
  const el = backupElement()
  if (!el) return
  try {
    el.muted = true
    const p = el.play()
    const done = () => {
      el.pause()
      el.currentTime = 0
      el.muted = false
    }
    if (p && typeof p.then === 'function') {
      p.then(() => {
        backupPrimed = true
        done()
      }).catch(() => {
        el.muted = false
      })
    } else {
      backupPrimed = true
      done()
    }
  } catch {
    // ignore: sound is optional
  }
}

function playBackup(): void {
  const el = backupElement()
  if (!el) return
  try {
    el.muted = false
    el.currentTime = 0
    void el.play()?.catch(() => {})
  } catch {
    // ignore: sound is optional
  }
}

/** How long to wait for a stopped context to resume before using the backup. */
const RESUME_WAIT_MS = 300

function playTones(a: AudioContext): void {
  const start = a.currentTime + 0.05
  ;[0, 0.22].forEach((offset, i) => {
    const osc = a.createOscillator()
    const gain = a.createGain()
    osc.type = 'sine'
    osc.frequency.value = i === 0 ? 880 : 1175
    gain.gain.setValueAtTime(0.0001, start + offset)
    gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18)
    osc.connect(gain).connect(a.destination)
    osc.start(start + offset)
    osc.stop(start + offset + 0.2)
  })
}

/**
 * Two short soft tones. Uses Web Audio only when it is running (or resumes
 * within RESUME_WAIT_MS); otherwise plays the backup element. Never creates a
 * context here (that needs a tap) and never leaves tones queued on a stopped
 * context, so a later tap cannot set them off late.
 */
export function playRestEndSound(): void {
  try {
    const a = ctx
    if (a && a.state === 'running') {
      playTones(a)
      return
    }
    if (!a) {
      playBackup()
      return
    }
    let settled = false
    const fallback = window.setTimeout(() => {
      if (settled) return
      settled = true
      playBackup()
    }, RESUME_WAIT_MS)
    void a
      .resume()
      .then(() => {
        if (settled || ctx !== a || a.state !== 'running') return
        settled = true
        window.clearTimeout(fallback)
        playTones(a)
      })
      .catch(() => {})
  } catch {
    // ignore: sound is optional
  }
}

/** Whether the backup element has been unlocked by a tap (device check). */
export function backupSoundReady(): boolean {
  return backupPrimed
}

export function vibrate(pattern: number | number[]): boolean {
  try {
    if (typeof navigator.vibrate === 'function') return navigator.vibrate(pattern)
  } catch {
    // ignore
  }
  return false
}

export const supportsVibration = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

let wakeLock: WakeLockSentinel | null = null

export async function acquireWakeLock(): Promise<boolean> {
  try {
    if (!('wakeLock' in navigator)) return false
    if (wakeLock && !wakeLock.released) return true
    wakeLock = await navigator.wakeLock.request('screen')
    return true
  } catch {
    return false
  }
}

export async function releaseWakeLock(): Promise<void> {
  try {
    await wakeLock?.release()
  } catch {
    // ignore
  }
  wakeLock = null
}

/** Current audio context state ("running", "suspended", "interrupted"), or null if never created. */
export function audioState(): string | null {
  return ctx?.state ?? null
}
