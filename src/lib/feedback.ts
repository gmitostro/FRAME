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

// Bug 13/12/2026 (iPhone): the alarm sometimes did not play at the end of a
// rest that ended while the app was away, and sometimes played "out of
// nowhere" right on return. Both came from the return: a rest that ended in
// the last 5 s before the return still beeped as the app opened, and one that
// ended earlier did not. Now the rule is one and the same every time: the
// alarm sounds only for a rest that ends while the app is on screen. To know
// that, the time the page last came on screen is kept here, from our own
// listener (iOS may run an overdue timer just before it tells the page it is
// visible again, so document.visibilityState alone is not enough).
let shownAt = Date.now()
let hiddenNow = false

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      hiddenNow = true
      // Leaving: drop any alarm still waiting to play (see stopStaleAlarm),
      // and keep the backup element muted until an alarm asks for sound, so
      // a play() that iOS holds back cannot be heard when the app reopens.
      stopStaleAlarm()
      muteBackup()
      return
    }
    hiddenNow = false
    shownAt = Date.now()
    // Back on screen: an alarm that iOS held back while hidden must not
    // start now. RestWatcher decides afresh whether this return deserves one.
    stopStaleAlarm()
    if (!ctx) return
    stateAtReturn = ctx.state
    resetAudio()
  })
}

/** Whether the page is on screen (true when there is no document, as in tests of pure code). */
export function onScreen(): boolean {
  if (typeof document === 'undefined') return true
  return !hiddenNow && document.visibilityState === 'visible'
}

/** When the page last came on screen (app opened or brought back). */
export function screenShownAt(): number {
  return shownAt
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

// ---------- The alarm itself ----------
//
// 02/12/2026: the first version (two soft tones, 0.4 s, 25% volume) was too
// quiet and too short for a gym. Now: three rounds of a rising two-note beep,
// about 2.2 s, near full scale, with a second harmonic so a phone speaker
// (weak in low frequencies) renders it louder. The samples are built once and
// shared by Web Audio and the backup element, so both sound the same.

const RATE = 22050
/** Notes of the alarm: start (s), frequency (Hz), length (s). */
export const ALARM_NOTES: { at: number; freq: number; len: number }[] = [0, 0.75, 1.5].flatMap((round) => [
  { at: round, freq: 1318.5, len: 0.15 },
  { at: round + 0.2, freq: 1760, len: 0.3 },
])
export const ALARM_SECONDS = 2.1
// 04/12/2026: 0.9 was too loud in real use; 0.55 is about 40% lower, same
// sound and length.
const PEAK = 0.55

let samples: Float32Array | null = null

/** The alarm as mono samples in [-1, 1], built once. */
function alarmSamples(): Float32Array {
  if (samples) return samples
  const out = new Float32Array(Math.ceil(RATE * ALARM_SECONDS))
  for (const { at, freq, len } of ALARM_NOTES) {
    const from = Math.floor(at * RATE)
    const n = Math.floor(len * RATE)
    for (let i = 0; i < n && from + i < out.length; i++) {
      const t = i / RATE
      // Short fade in and out (no clicks), full level in between.
      const env = Math.min(1, t / 0.01, (len - t) / 0.03)
      const wave = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(4 * Math.PI * freq * t)
      out[from + i] = (wave / 1.35) * env * PEAK
    }
  }
  samples = out
  return out
}

/** The alarm as a small WAV file, built once in memory. */
function toneWavUrl(): string {
  const rate = RATE
  const data = Int16Array.from(alarmSamples(), (x) => Math.round(x * 32767))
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
      const el = new Audio(toneWavUrl())
      el.preload = 'auto'
      // Last guard (bug 13/12/2026): if iOS lets out a play() it held back,
      // long after the alarm was asked for, silence it at once.
      el.addEventListener?.('playing', () => {
        if (!el.muted && Date.now() - lastAlarmAt > STALE_AFTER_MS) {
          el.muted = true
          el.pause()
        }
      })
      backup = el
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

// Bug 07/12/2026 (iPhone): the alarm played when the user opened the app.
// The rest ended while the app was in the background; iOS did not refuse the
// alarm's play() but held it back, and let it out when the app came back on
// screen, long after the rest. Now nothing is played while the page is
// hidden, a pending fallback is cancelled on leaving, and on return any
// alarm not asked for in the last moments is stopped.

let lastAlarmAt = 0
let pendingFallback: number | undefined
/** A backup alarm that starts later than this after it was asked for is stale. */
const STALE_AFTER_MS = 1500

function muteBackup(): void {
  if (!backup) return
  try {
    backup.muted = true
  } catch {
    // ignore
  }
}

/** Stops a held-back or late alarm on the backup element. */
function stopStaleAlarm(): void {
  if (pendingFallback !== undefined) {
    window.clearTimeout(pendingFallback)
    pendingFallback = undefined
  }
  if (!backup) return
  if (Date.now() - lastAlarmAt < 500) return
  try {
    backup.pause()
    backup.currentTime = 0
  } catch {
    // ignore
  }
}

function playBackup(): void {
  if (!onScreen()) return
  const el = backupElement()
  if (!el) return
  lastAlarmAt = Date.now()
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
  const data = alarmSamples()
  const buffer = a.createBuffer(1, data.length, RATE)
  buffer.getChannelData(0).set(data)
  const src = a.createBufferSource()
  src.buffer = buffer
  src.connect(a.destination)
  src.start(a.currentTime + 0.05)
}

/**
 * The rest-end alarm (ALARM_NOTES). Uses Web Audio only when it is running (or resumes
 * within RESUME_WAIT_MS); otherwise plays the backup element. Never creates a
 * context here (that needs a tap) and never leaves tones queued on a stopped
 * context, so a later tap cannot set them off late.
 */
export function playRestEndSound(): void {
  // Hidden page: iOS would hold the sound back and play it on return.
  if (!onScreen()) return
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
      if (pendingFallback === fallback) pendingFallback = undefined
      if (settled) return
      settled = true
      playBackup()
    }, RESUME_WAIT_MS)
    pendingFallback = fallback
    void a
      .resume()
      .then(() => {
        if (settled || ctx !== a || a.state !== 'running' || !onScreen()) return
        settled = true
        window.clearTimeout(fallback)
        if (pendingFallback === fallback) pendingFallback = undefined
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
