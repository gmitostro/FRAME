/* Tab bar stays at the bottom of the screen (iOS viewport guard).
 * 1) Normal browser: bar bottom == viewport bottom, also after typing in a field.
 * 2) Simulated iOS bug: installed app (navigator.standalone) on a 402x874 screen
 *    whose layout viewport iOS left shrunk to 684 px after the keyboard. The
 *    guard must anchor the bar to the real screen bottom (874), not mid-screen.
 * Usage: npm run build && node e2e/tabbar.cjs
 */
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')

const PORT = 4183
const BASE = `http://localhost:${PORT}/`
const log = (m) => console.log(`  ✓ ${m}`)
function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`)
}

async function startServer() {
  const vite = path.join(__dirname, '..', 'node_modules', 'vite', 'bin', 'vite.js')
  const proc = spawn(process.execPath, [vite, 'preview', '--port', String(PORT), '--strictPort'], { cwd: path.join(__dirname, '..'), stdio: 'ignore' })
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(BASE)).ok) return proc
    } catch {}
    await new Promise((r) => setTimeout(r, 200))
  }
  proc.kill()
  throw new Error('preview server did not start')
}

const barBottom = (page) => page.evaluate(() => document.querySelector('.tabbar').getBoundingClientRect().bottom)

;(async () => {
  const server = await startServer()
  const browser = await chromium.launch()
  try {
    // 1) Normal browser
    let ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
    let page = await ctx.newPage()
    await page.goto(BASE + '#/treinos')
    await page.waitForSelector('.tabbar')
    await page.waitForTimeout(1000)
    assert(Math.abs((await barBottom(page)) - 844) <= 1, `bar at bottom (got ${await barBottom(page)})`)
    log('navegador comum: barra no rodapé')
    await page.mouse.wheel(0, 3000)
    await page.waitForTimeout(300)
    assert(Math.abs((await barBottom(page)) - 844) <= 1, 'bar at bottom after scroll')
    log('navegador comum: barra no rodapé depois de rolar')
    await ctx.close()

    // 2) Simulated iOS standalone with a shrunk layout viewport
    ctx = await browser.newContext({ viewport: { width: 402, height: 684 }, screen: { width: 402, height: 874 }, deviceScaleFactor: 1 })
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }))
    page = await ctx.newPage()
    await page.goto(BASE + '#/treinos')
    await page.waitForSelector('.tabbar')
    await page.waitForTimeout(1000)
    const b = await barBottom(page)
    assert(Math.abs(b - 874) <= 1, `bar anchored to real screen bottom 874 (got ${b})`)
    log(`app instalado com viewport encolhido: barra em ${b}px (tela 874px), não no meio`)
    await ctx.close()
  } finally {
    await browser.close()
    server?.kill()
  }
  console.log('tabbar: ok')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
