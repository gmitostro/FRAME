import { describe, expect, it } from 'vitest'
import { ALERT_WINDOW_MS, shouldSoundAlarm } from '../src/app/RestWatcher'

// Bug 13/12/2026: the alarm sometimes stayed silent and sometimes sounded
// "out of nowhere" on return to the app. One rule now: it sounds only for a
// rest that ends while the app is on screen.
const shown = 100_000

describe('rest-end alarm rule', () => {
  it('rest ends with the app on screen -> sounds', () => {
    expect(shouldSoundAlarm(160_000, 160_010, shown, true)).toBe(true)
  })

  it('rest ended 2 s before the app came back -> silent on return (sounded before the fix)', () => {
    expect(shouldSoundAlarm(shown - 2000, shown + 50, shown, true)).toBe(false)
  })

  it('rest ended long before the app came back -> silent', () => {
    expect(shouldSoundAlarm(shown - 60_000, shown + 50, shown, true)).toBe(false)
  })

  it('app not on screen -> silent', () => {
    expect(shouldSoundAlarm(160_000, 160_010, shown, false)).toBe(false)
  })

  it('timer frozen by iOS without a visibility event runs late -> silent', () => {
    expect(shouldSoundAlarm(160_000, 160_000 + ALERT_WINDOW_MS + 1, shown, true)).toBe(false)
  })

  it('+15 s tapped after return, new end on screen -> sounds', () => {
    expect(shouldSoundAlarm(shown + 15_000, shown + 15_020, shown, true)).toBe(true)
  })
})
