/* Training days have one source: each workout's weekday (set in Treinos).
 * Moving a workout to another day must update both the home week strip and
 * the read-only days shown in Ajustes.
 * Usage: npm run build && node e2e/days.cjs
 */
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')

const PORT = 4184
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

const homePlanned = (page) => page.$$eval('.week .day', (els) => els.map((e) => e.classList.contains('planned')))
const settingsOn = (page) => page.$$eval('.chips .chip[data-on]', (els) => els.slice(0, 7).map((e) => e.getAttribute('data-on') === 'true'))

;(async () => {
  const server = await startServer()
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(BASE)
    await page.waitForSelector('.week .day')
    // Week order is Mon..Sun. Seed: Mon, Tue, Wed, Thu.
    assert(JSON.stringify(await homePlanned(page)) === JSON.stringify([true, true, true, true, false, false, false]), 'seed days on home')
    await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
    await page.waitForSelector('.chip[data-on]')
    assert(JSON.stringify(await settingsOn(page)) === JSON.stringify([true, true, true, true, false, false, false]), 'seed days in Ajustes')
    log('Ajustes shows the same days as the home screen')

    // Move "Full Body B" Thu -> Fri and "Frame B" Wed -> Thu.
    for (const [name, day] of [['Full Body B', 'Sex'], ['Frame B', 'Qui']]) {
      await page.getByRole('link', { name: 'Treinos', exact: true }).click()
      await page.locator('a', { hasText: name }).first().click()
      await page.getByRole('button', { name: day, exact: true }).click()
      await page.getByRole('button', { name: 'Voltar' }).click()
    }
    await page.getByRole('link', { name: 'Início', exact: true }).click()
    await page.waitForSelector('.week .day')
    assert(JSON.stringify(await homePlanned(page)) === JSON.stringify([true, true, false, true, true, false, false]), 'home follows new days')
    await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
    await page.waitForSelector('.chip[data-on]')
    assert(JSON.stringify(await settingsOn(page)) === JSON.stringify([true, true, false, true, true, false, false]), 'Ajustes follows new days')
    log('changing a workout day updates home and Ajustes (Seg, Ter, Qui, Sex)')
  } finally {
    await browser.close()
    server.kill()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
