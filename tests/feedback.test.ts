import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Fake browser audio: a Web Audio context whose resume() can be held back
// (as iOS does outside a tap) and an <audio> element that records play().
type Ctx = {
  state: string
  currentTime: number
  oscillators: number
  resumeCalls: number
  allowResume: boolean
  pending: (() => void)[]
}
let contexts: Ctx[] = []
let elementPlays = 0
let elementMutedPlays = 0
let elementPauses = 0

class FakeContext {
  c: Ctx
  constructor() {
    this.c = { state: 'suspended', currentTime: 0, oscillators: 0, resumeCalls: 0, allowResume: true, pending: [] }
    contexts.push(this.c)
  }
  get state() { return this.c.state }
  get currentTime() { return this.c.currentTime }
  get destination() { return {} }
  resume() {
    this.c.resumeCalls++
    return new Promise<void>((res) => {
      const go = () => { this.c.state = 'running'; res() }
      if (this.c.allowResume) queueMicrotask(go)
      else this.c.pending.push(go)
    })
  }
  close() { this.c.state = 'closed'; return Promise.resolve() }
  createBuffer(_ch: number, length: number) {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }
  createBufferSource() {
    const c = this.c
    return { buffer: null as unknown, connect: (n: unknown) => n, start: () => { c.oscillators++ } }
  }
}

let lastAudio: FakeAudio | null = null
class FakeAudio {
  muted = false
  currentTime = 0
  preload = ''
  listeners: Record<string, (() => void)[]> = {}
  constructor(public src: string) {
    lastAudio = this
  }
  addEventListener(t: string, f: () => void) {
    ;(this.listeners[t] ??= []).push(f)
  }
  emit(t: string) {
    this.listeners[t]?.forEach((f) => f())
  }
  play() {
    if (this.muted) elementMutedPlays++
    else elementPlays++
    return Promise.resolve()
  }
  pause() { elementPauses++ }
}

let docListeners: Record<string, (() => void)[]> = {}
const doc = { visibilityState: 'visible', addEventListener: (t: string, f: () => void) => { (docListeners[t] ??= []).push(f) } }

async function load() {
  vi.resetModules()
  return import('../src/lib/feedback')
}
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  contexts = []
  lastAudio = null
  elementPlays = 0
  elementMutedPlays = 0
  elementPauses = 0
  docListeners = {}
  doc.visibilityState = 'visible'
  vi.stubGlobal('window', {
    AudioContext: FakeContext,
    setTimeout: (fn: () => void, ms?: number) => globalThis.setTimeout(fn, ms),
    clearTimeout: (h: number) => globalThis.clearTimeout(h),
  })
  vi.stubGlobal('document', doc)
  vi.stubGlobal('Audio', FakeAudio)
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:tones')
  vi.stubGlobal('Blob', class { constructor(public parts: unknown[]) {} })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('rest-end sound', () => {
  it('alarm is about 2 s long, three rounds of two notes, all inside the sound', async () => {
    const f = await load()
    expect(f.ALARM_NOTES).toHaveLength(6)
    expect(f.ALARM_SECONDS).toBeGreaterThanOrEqual(2)
    for (const n of f.ALARM_NOTES) expect(n.at + n.len).toBeLessThanOrEqual(f.ALARM_SECONDS)
  })

  it('plays the tones with Web Audio when the context is running', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    expect(contexts[0].state).toBe('running')
    f.playRestEndSound()
    expect(contexts[0].oscillators).toBe(1)
    expect(elementPlays).toBe(0)
  })

  it('a tap also unlocks the backup element (muted play)', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    expect(elementMutedPlays).toBe(1)
    expect(f.backupSoundReady()).toBe(true)
    f.unlockAudio()
    await flush()
    expect(elementMutedPlays).toBe(1) // primed once only
  })

  it('bug 30/11: context stopped at the end of the rest -> backup plays now, no tones queued for a later tap', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    // iOS stopped the context during the rest and refuses to resume without a tap.
    contexts[0].state = 'interrupted'
    contexts[0].allowResume = false
    vi.useFakeTimers()
    f.playRestEndSound()
    expect(elementPlays).toBe(0)
    vi.advanceTimersByTime(300)
    expect(elementPlays).toBe(1)
    // The tap on "X" later resumes the context: nothing must play late.
    contexts[0].pending.forEach((go) => go())
    await Promise.resolve()
    await Promise.resolve()
    expect(contexts[0].oscillators).toBe(0)
  })

  it('after returning from the background without a tap -> backup plays, no context created outside a tap', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    docListeners.visibilitychange.forEach((fn) => fn())
    expect(contexts[0].state).toBe('closed')
    f.playRestEndSound()
    expect(contexts).toHaveLength(1)
    expect(elementPlays).toBe(1)
  })

  it('a stopped context that resumes quickly (inside a tap) still uses Web Audio', async () => {
    const f = await load()
    f.unlockAudio() // creates the context and asks it to resume
    f.playRestEndSound()
    await flush()
    expect(contexts[0].oscillators).toBe(1)
    expect(elementPlays).toBe(0)
  })

  it('bug 07/12: rest ends while the app is hidden -> nothing is played (iOS would play it on reopening)', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    doc.visibilityState = 'hidden'
    docListeners.visibilitychange.forEach((fn) => fn())
    f.playRestEndSound()
    await flush()
    expect(contexts[0].oscillators).toBe(0)
    expect(elementPlays).toBe(0)
  })

  it('bug 07/12: a fallback waiting when the app is hidden is cancelled', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    contexts[0].state = 'interrupted'
    contexts[0].allowResume = false
    vi.useFakeTimers()
    f.playRestEndSound()
    doc.visibilityState = 'hidden'
    docListeners.visibilitychange.forEach((fn) => fn())
    vi.advanceTimersByTime(1000)
    expect(elementPlays).toBe(0)
  })

  it('bug 07/12: on return to the screen a held-back alarm is stopped', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    docListeners.visibilitychange.forEach((fn) => fn()) // context closed
    vi.useFakeTimers()
    vi.setSystemTime(10_000)
    f.playRestEndSound() // backup element asked to play
    expect(elementPlays).toBe(1)
    const before = elementPauses
    vi.setSystemTime(70_000) // app reopened a minute later
    doc.visibilityState = 'hidden'
    docListeners.visibilitychange.forEach((fn) => fn())
    doc.visibilityState = 'visible'
    docListeners.visibilitychange.forEach((fn) => fn())
    expect(elementPauses).toBeGreaterThan(before)
  })

  it('an alarm asked for right on return is not stopped by the return itself', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    vi.useFakeTimers()
    vi.setSystemTime(10_000)
    docListeners.visibilitychange.forEach((fn) => fn())
    f.playRestEndSound()
    const before = elementPauses
    docListeners.visibilitychange.forEach((fn) => fn())
    expect(elementPauses).toBe(before)
    expect(elementPlays).toBe(1)
  })

  it('bug 13/12: leaving mutes the backup element, so a play() iOS held back is silent on return', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    f.playRestEndSound()
    await flush()
    doc.visibilityState = 'hidden'
    docListeners.visibilitychange.forEach((fn) => fn())
    expect(lastAudio!.muted).toBe(true)
  })

  it('bug 13/12: a backup alarm that starts long after it was asked for is silenced at once', async () => {
    const f = await load()
    f.unlockAudio()
    await flush()
    docListeners.visibilitychange.forEach((fn) => fn()) // context closed -> backup
    vi.useFakeTimers()
    vi.setSystemTime(10_000)
    f.playRestEndSound()
    expect(elementPlays).toBe(1)
    // Starts on time: left alone.
    lastAudio!.emit('playing')
    expect(lastAudio!.muted).toBe(false)
    // iOS lets it out a minute later (no visibility event in between).
    const before = elementPauses
    vi.setSystemTime(70_000)
    lastAudio!.emit('playing')
    expect(lastAudio!.muted).toBe(true)
    expect(elementPauses).toBe(before + 1)
  })

  it('bug 13/12: hidden until our own listener hears the return, and the return time is kept', async () => {
    const f = await load()
    vi.useFakeTimers()
    vi.setSystemTime(10_000)
    doc.visibilityState = 'hidden'
    docListeners.visibilitychange.forEach((fn) => fn())
    expect(f.onScreen()).toBe(false)
    // iOS reports visible but has not dispatched the event yet: still hidden for us.
    doc.visibilityState = 'visible'
    vi.setSystemTime(50_000)
    expect(f.onScreen()).toBe(false)
    docListeners.visibilitychange.forEach((fn) => fn())
    expect(f.onScreen()).toBe(true)
    expect(f.screenShownAt()).toBe(50_000)
  })
})
