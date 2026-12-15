import { useEffect } from 'react'
import { mutateSession } from '../data/repo'
import { applyTimerAction } from '../domain/session'
import * as T from '../domain/timer'
import { acquireWakeLock, onScreen, playRestEndSound, releaseWakeLock, screenShownAt, unlockAudio, vibrate } from '../lib/feedback'
import { useActiveSession, useSettings } from './hooks'

/**
 * App-level side effects of an active workout, independent of the screen
 * being shown (workout, home, history...):
 * - rest-end alert: scheduled for the exact end time from timestamps;
 * - screen wake lock while a workout is active;
 * - audio unlock on any tap (iOS needs a gesture to start or revive audio).
 *
 * Browsers suspend JavaScript in the background (always on iOS). The alert
 * sounds only for a rest that ends while the app is on screen (see
 * shouldSoundAlarm). A rest that ended while the app was away is never
 * announced late, on return: the screen shows the overrun instead.
 */
export const ALERT_WINDOW_MS = 3000

/**
 * Whether the rest-end alarm should sound now. One rule, every time
 * (bug 13/12/2026: a rest that ended up to 5 s before the app came back
 * still beeped on return, one that ended earlier did not):
 * - the app is on screen now;
 * - the rest ended after the app last came on screen (not while it was away);
 * - the end was just now (a timer that iOS froze without telling the page
 *   runs late on return; then the end is far behind and nothing plays).
 */
export function shouldSoundAlarm(endedAt: number, now: number, shownAt: number, visible: boolean): boolean {
  return visible && endedAt >= shownAt && now - endedAt <= ALERT_WINDOW_MS
}

/**
 * Taps that may unlock audio. By the HTML rules a touch counts as a user
 * gesture only when the finger lifts (pointerup / touchend / click), not on
 * pointerdown, so on iPhone pointerdown alone often failed to unlock the
 * sound (part of bug 13/12/2026: the alarm sometimes stayed silent).
 */
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const

export function RestWatcher() {
  const session = useActiveSession()
  const settings = useSettings()
  const timer = session?.restTimer ?? null
  const sessionId = session?.id ?? null

  // Audio must be (re)started from a user gesture on iOS; any tap will do.
  useEffect(() => {
    const onTap = () => unlockAudio()
    for (const type of UNLOCK_EVENTS) window.addEventListener(type, onTap, { passive: true, capture: true })
    return () => {
      for (const type of UNLOCK_EVENTS) window.removeEventListener(type, onTap, { capture: true })
    }
  }, [])

  // Keep the screen on for the whole workout, not only on the workout screen.
  const keepOn = !!sessionId && !!settings?.keepScreenOn
  useEffect(() => {
    if (!keepOn) return
    void acquireWakeLock()
    // The browser releases the lock whenever the page is hidden.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquireWakeLock()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      void releaseWakeLock()
    }
  }, [keepOn])

  // Rest-end alert.
  const sound = settings?.soundEnabled ?? false
  const haptics = settings?.hapticsEnabled ?? false
  useEffect(() => {
    if (!sessionId || !timer || timer.alerted || timer.pausedAt !== null) return
    let handle: number | undefined
    let done = false

    const fire = () => {
      if (done) return
      // Hidden (screen locked, app in background): play nothing now. iOS would
      // hold the sound back and play it when the app is opened again (bug
      // 07/12/2026). The return to the screen calls fire again and decides.
      if (!onScreen()) return
      const now = Date.now()
      const remaining = T.remainingMs(timer, now)
      if (remaining > 0) {
        schedule()
        return
      }
      done = true
      if (shouldSoundAlarm(now + remaining, now, screenShownAt(), true)) {
        if (sound) playRestEndSound()
        if (haptics) vibrate([120, 80, 120])
      }
      // Mark only this timer instance; a newer one must keep its own alert.
      void mutateSession(sessionId, (s, now) =>
        s.restTimer && s.restTimer.setId === timer.setId && s.restTimer.startedAt === timer.startedAt && !s.restTimer.alerted
          ? applyTimerAction(s, { type: 'markAlerted' }, now)
          : s,
      ).catch((err) => console.error('[FRAME] markAlerted failed', err))
    }
    const schedule = () => {
      window.clearTimeout(handle)
      handle = window.setTimeout(fire, Math.max(0, T.remainingMs(timer, Date.now())))
    }
    // Timers do not run while the app is suspended: re-check on return.
    const onVisible = () => {
      if (document.visibilityState === 'visible') fire()
    }

    schedule()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      done = true
      window.clearTimeout(handle)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [sessionId, timer, sound, haptics])

  return null
}
