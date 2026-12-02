/**
 * iOS standalone (home-screen) viewport guard.
 *
 * On iOS 18 the installed PWA sometimes keeps a "shrunken" or shifted
 * viewport after the keyboard closes (or after returning from the
 * background). Everything anchored with `position: fixed; bottom: 0` then
 * floats in the middle of the screen while the page keeps rendering below
 * it — the tab bar seen mid-screen in user reports (01/12/2026).
 *
 * The guard measures the real screen height and publishes it as
 * `--app-h` on <html>. While it is set (class `vp-pinned`), the bottom
 * bars are anchored from the top using that height instead of trusting
 * the viewport's bottom edge. It also nudges the window scroll so iOS
 * recomputes a viewport it left shifted.
 */

function isEditable(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type
    return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'color'].includes(type)
  }
  return (el as HTMLElement).isContentEditable === true
}

function isIosStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true
}

/** Full height the app should occupy right now, in CSS px. */
export function stableAppHeight(): number {
  const vv = window.visualViewport
  const candidates = [window.innerHeight, document.documentElement.clientHeight]
  if (vv) candidates.push(vv.height + vv.offsetTop)
  if (isIosStandalone()) {
    // Installed with viewport-fit=cover the app fills the whole screen.
    const portrait = window.matchMedia('(orientation: portrait)').matches
    candidates.push(portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height))
  }
  return Math.round(Math.max(...candidates.filter((n) => Number.isFinite(n) && n > 0)))
}

export function installViewportGuard(): () => void {
  const root = document.documentElement
  const timers: number[] = []

  const apply = () => {
    // While typing, let iOS manage the viewport (keyboard open).
    if (isEditable(document.activeElement)) return
    root.style.setProperty('--app-h', `${stableAppHeight()}px`)
    root.classList.add('vp-pinned')
    // Nudge: makes iOS drop a viewport it left shifted/shrunk.
    window.scrollTo(window.scrollX, window.scrollY)
  }

  const schedule = () => {
    while (timers.length) window.clearTimeout(timers.pop())
    apply()
    // iOS finishes the keyboard animation late; re-check after it.
    for (const ms of [120, 400, 900]) timers.push(window.setTimeout(apply, ms))
  }

  const onVisibility = () => {
    if (document.visibilityState === 'visible') schedule()
  }

  window.addEventListener('focusout', schedule)
  window.addEventListener('resize', schedule)
  window.addEventListener('orientationchange', schedule)
  window.addEventListener('pageshow', schedule)
  document.addEventListener('visibilitychange', onVisibility)
  window.visualViewport?.addEventListener('resize', schedule)
  schedule()

  return () => {
    while (timers.length) window.clearTimeout(timers.pop())
    window.removeEventListener('focusout', schedule)
    window.removeEventListener('resize', schedule)
    window.removeEventListener('orientationchange', schedule)
    window.removeEventListener('pageshow', schedule)
    document.removeEventListener('visibilitychange', onVisibility)
    window.visualViewport?.removeEventListener('resize', schedule)
    root.classList.remove('vp-pinned')
  }
}
