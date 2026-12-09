/* Unilateral rest between sides e2e (Chromium, iPhone 13 viewport, controlled clock).
 * Usage: npm run build && node e2e/unilateral.cjs [screenshot-dir]
 */
const { chromium, devices } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')

const PORT = 4179
const BASE = `http://localhost:${PORT}/`
const shots = process.argv[2]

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

;(async () => {
  const server = await startServer()
  const browser = await chromium.launch()
  const { defaultBrowserType: _d, ...iphone } = devices['iPhone 13']
  const context = await browser.newContext({ ...iphone, ...(shots ? {} : { deviceScaleFactor: 1 }), locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.clock.install({ time: new Date('2026-11-24T18:30:00-03:00') })
  const label = () => page.locator('.timer-label').innerText()
  const time = () => page.locator('.timer-time').innerText()

  try {
    await page.goto(BASE)
    await page.getByRole('link', { name: 'Treinos', exact: true }).click()
    await page.getByRole('button', { name: 'Novo treino' }).click()
    await page.getByRole('button', { name: 'Adicionar exercício' }).click()
    await page.getByPlaceholder('Buscar exercício').fill('rosca concentrada')
    await page.locator('.sheet .list-row', { hasText: 'Rosca concentrada' }).first().click()
    await page.locator('article', { hasText: 'Rosca concentrada' }).waitFor()
    await page.getByRole('button', { name: 'Voltar' }).click()
    await page.locator('article', { has: page.locator('.card-title', { hasText: /^Novo treino$/ }) }).getByRole('button', { name: 'Iniciar' }).click()
    await page.getByRole('button', { name: /^FIRE/ }).click() // academia
    await page.locator('.logger-submit').waitFor()

    // Warm-up first if the exercise has one: no side button on warm-ups.
    const side = page.getByRole('button', { name: 'Lado 1 feito: descansar' })
    while ((await page.locator('.logger-submit').innerText()).includes('aquecimento')) {
      assert((await side.count()) === 0, 'no side button on warm-up')
      await page.locator('.logger-submit').click()
      await page.waitForTimeout(200)
    }
    if (shots) await page.screenshot({ path: path.join(shots, '1-antes.png') })

    await side.click()
    await page.locator('.timer-dock').waitFor()
    assert((await label()).toLowerCase() === 'entre lados', `dock label ${await label()}`)
    const sets = await page.locator('.set-row.done').count()
    const submit = await page.locator('.logger-submit').innerText()
    assert(/Lado 2 feito: concluir série 1/.test(submit), `submit label ${submit}`)
    log(`side 1 starts "${await label()}" at ${await time()}, no set logged yet`)
    await page.clock.fastForward(20_000)
    if (shots) await page.screenshot({ path: path.join(shots, '2-entre-lados.png') })

    // Undo, then again
    await page.getByRole('button', { name: 'Desfazer lado 1 feito' }).click()
    await page.locator('.timer-dock').waitFor({ state: 'detached' })
    log('undo removes the side rest')
    await side.click()
    await page.locator('.timer-dock').waitFor()

    await page.locator('.logger-submit').click()
    await page.waitForFunction((n) => document.querySelectorAll('.set-row.done').length === n + 1, sets)
    assert((await label()).toLowerCase() === 'descanso', `dock label after set ${await label()}`)
    assert(await side.isVisible(), 'side button back for the next set')
    log(`second side logs the set once; normal rest "${await label()}" ${await time()}`)
    if (shots) await page.screenshot({ path: path.join(shots, '3-depois.png') })
    assert(errors.length === 0, errors.join('\n'))
    console.log('unilateral e2e passed')
  } catch (e) {
    console.error(e)
    process.exitCode = 1
  } finally {
    await browser.close()
    server.kill()
  }
})()
