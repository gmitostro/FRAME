/* Two gyms e2e (Chromium, iPhone 13 viewport): FRFB V2.3 with gym alternatives.
 * Usage: npm run build && node e2e/gyms.cjs [screenshot-dir]
 */
const { chromium, devices } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')

const PORT = 4181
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
  // A Monday: Frame A is today's workout.
  await page.clock.install({ time: new Date('2026-12-14T18:30:00-03:00') })
  const shot = async (name) => shots && page.screenshot({ path: path.join(shots, name) })

  try {
    await page.goto(BASE)
    await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
    await page.getByRole('button', { name: /^Carregar ficha FRFB V2/ }).click()
    await page.locator('.sheet-footer .btn-primary').click()
    await page.getByRole('link', { name: 'Início', exact: true }).click()
    await page.getByRole('button', { name: 'Iniciar treino' }).click()

    const fire = page.getByRole('button', { name: /^FIRE/ })
    const sky = page.getByRole('button', { name: /^SKY FIT/ })
    await fire.waitFor()
    assert((await fire.innerText()).includes('Elevação lateral na polia no lugar de Elevação lateral na máquina unilateral'), `FIRE swaps: ${await fire.innerText()}`)
    assert((await sky.innerText()).includes('Crossover na polia no lugar de Crucifixo inclinado na máquina'), `SKY FIT swaps: ${await sky.innerText()}`)
    log('gym sheet lists what changes at each gym')
    await shot('1-escolher-academia.png')

    await fire.click()
    await page.locator('.logger-submit').waitFor()
    const top = await page.locator('.wk-top .title strong').innerText()
    assert(top === 'Frame A · FIRE', `top bar: ${top}`)
    const body = await page.locator('.workout').innerText()
    assert(body.includes('Elevação lateral na polia'), 'alternative is the current exercise')
    assert(body.includes('Substitui Elevação lateral na máquina unilateral'), 'shows what it replaces')
    log('at FIRE the lateral raise is done on the cable, marked as replacing the machine')
    await shot('2-treino-na-fire.png')

    // Discard and check SKY FIT keeps the machine and uses the cable fly.
    await page.locator('.wk-top button').last().click()
    await page.getByRole('button', { name: 'Descartar treino' }).click()
    await page.locator('.sheet-footer .btn-danger').click()
    await page.getByRole('button', { name: 'Iniciar treino' }).click()
    const skyFirst = await page.locator('.gym-option').first().innerText()
    assert(skyFirst.startsWith('FIRE'), 'last used gym first')
    await sky.click()
    await page.locator('.logger-submit').waitFor()
    assert((await page.locator('.workout').innerText()).includes('Elevação lateral na máquina unilateral'), 'machine at SKY FIT')
    log('at SKY FIT the machine stays; last used gym is offered first')

    // Editor: alternatives per gym.
    await page.goto(BASE + '#/treinos')
    await page.locator('article', { has: page.locator('.card-title', { hasText: /^Frame A$/ }) }).getByRole('link', { name: 'Editar' }).click()
    const card = page.locator('article', { hasText: 'Elevação lateral na máquina unilateral' }).first()
    await card.getByRole('button', { name: 'Alternativa na FIRE' }).scrollIntoViewIfNeeded()
    assert((await card.getByRole('button', { name: 'Alternativa na FIRE' }).innerText()).includes('Elevação lateral na polia'), 'editor shows FIRE alternative')
    assert((await card.getByRole('button', { name: 'Alternativa na SKY FIT' }).innerText()).includes('Mesmo exercício'), 'editor shows no SKY FIT alternative')
    log('editor shows the alternative for each gym')
    const kelsoCard = page.locator('article', { hasText: 'Kelso shrug' }).first()
    await kelsoCard.getByRole('button', { name: 'Alternativa na FIRE' }).scrollIntoViewIfNeeded()
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert(wide <= 0, `editor wider than the screen by ${wide}px (long alternative name)`)
    log('long alternative names (Kelso na FIRE) wrap instead of widening the page')
    await shot('3-editar-alternativas.png')

    // Load step per gym: SKY FIT 4 kg on the single-arm lateral raise machine.
    const skyStep = card.getByRole('group', { name: 'Degrau de peso na SKY FIT' })
    const plus = skyStep.getByRole('button', { name: /^Aumentar/ })
    for (let i = 0; i < 3; i++) {
      // Keep it clear of the tab bar and the running-workout banner.
      await plus.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await plus.click()
    }
    await page.waitForFunction(() => [...document.querySelectorAll('[role=group]')].some((g) => g.getAttribute('aria-label') === 'Degrau de peso na SKY FIT' && g.textContent.includes('4')))
    log('load step set per gym in the editor (SKY FIT 4 kg)')
    await skyStep.scrollIntoViewIfNeeded()
    await shot('4-degrau-por-academia.png')

    // The running SKY FIT workout uses 4 kg steps on that exercise.
    await page.goto(BASE + '#/treino')
    await page.locator('.logger-submit').waitFor()
    const weight = page.locator('.logger .stepper').first()
    await weight.getByRole('button', { name: /^Aumentar/ }).click()
    const shown = await weight.locator('input, .stepper-value, span').first().inputValue().catch(() => weight.innerText())
    assert(String(shown).replace(',', '.').includes('4'), `+ adds 4 kg at SKY FIT, shows ${shown}`)
    log('at SKY FIT the + button adds 4 kg')
    await page.locator('.wk-top button').last().click()
    await page.getByRole('button', { name: 'Descartar treino' }).click()
    await page.locator('.sheet-footer .btn-danger').click()

    // Gyms in Ajustes: add Smart Fit, deactivate FIRE.
    await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
    await page.getByPlaceholder('Nome da academia').fill('Smart Fit')
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click()
    await page.getByRole('textbox', { name: 'Nome Smart Fit' }).waitFor()
    const fireRow = page.locator('.row', { has: page.getByRole('textbox', { name: 'Nome FIRE' }) })
    await fireRow.getByRole('button', { name: 'Desativar' }).click()
    await page.getByText('Desativada · histórico guardado').waitFor()
    log('Ajustes: Smart Fit added, FIRE deactivated (history kept)')
    await page.getByRole('textbox', { name: 'Nome Smart Fit' }).scrollIntoViewIfNeeded()
    await shot('5-ajustes-academias.png')

    await page.getByRole('link', { name: 'Início', exact: true }).click()
    await page.getByRole('button', { name: 'Iniciar treino' }).click()
    await page.locator('.gym-option').first().waitFor()
    const names = await page.locator('.gym-option').allInnerTexts()
    assert(names.length === 2 && names.some((n) => n.startsWith('SKY FIT')) && names.some((n) => n.startsWith('Smart Fit')), `picker: ${names.join(' | ')}`)
    log('picker offers SKY FIT and Smart Fit, not the deactivated FIRE')
    await shot('6-escolher-3-academias.png')

    assert(errors.length === 0, errors.join('\n'))
    console.log('gyms e2e passed')
  } catch (e) {
    console.error(e)
    if (shots) await page.screenshot({ path: path.join(shots, 'falha.png') })
    process.exitCode = 1
  } finally {
    await browser.close()
    server.kill()
  }
})()
