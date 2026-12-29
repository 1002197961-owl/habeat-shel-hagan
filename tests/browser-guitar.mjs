// Toy-guitar listening, end to end in a browser, with a software "microphone":
// an oscillator stands in for each fret button. No real hardware is tested here.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const base = process.env.PREVIEW_TEST_URL || 'http://127.0.0.1:3010'
const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5]
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-webgl']})
try {
  // Layout: no scrolling, all eight buttons visible, at four sizes.
  for (const [w, h] of [[390, 844], [844, 390], [800, 1280], [1280, 800]]) {
    const page = await browser.newPage({viewport: {width: w, height: h}, hasTouch: true})
    await page.goto(base + '/guitar')
    const m = await page.evaluate(() => ({
      scroll: document.documentElement.scrollHeight > innerHeight + 2 || document.documentElement.scrollWidth > innerWidth + 2,
      frets: [...document.querySelectorAll('.fret')].filter(e => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight && r.width >= 28 && r.height >= 28 }).length
    }))
    assert.equal(m.scroll, false, `scroll at ${w}x${h}`)
    assert.equal(m.frets, 8, `frets at ${w}x${h}`)
    await page.close()
  }

  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  await ctx.addInitScript(() => {
    const ac = new AudioContext(), osc = ac.createOscillator(), gain = ac.createGain(), out = ac.createMediaStreamDestination()
    osc.type = 'square'; gain.gain.value = 0; osc.connect(gain).connect(out); osc.start()
    window.__micRequests = 0
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value: async () => { window.__micRequests++; await ac.resume(); return out.stream.clone() }})
    window.toyPress = (f, ms = 320) => new Promise(r => { osc.frequency.value = f; gain.gain.value = 0.25; setTimeout(() => { gain.gain.value = 0; setTimeout(r, 330) }, ms) })
  })
  const page = await ctx.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(base + '/guitar')
  await page.locator('#setup[open]').waitFor()
  assert.equal(await page.locator('#start').isDisabled(), true)
  assert.equal(await page.evaluate(() => window.__micRequests), 0, 'no microphone before the adult asks')

  // Calibration: two presses per button; a mismatched second press restarts the button.
  await page.locator('#calBtn').click()
  await page.waitForFunction(() => document.getElementById('cal').textContent.includes('כפתור 1'))
  await page.evaluate(f => window.toyPress(f), SCALE[0])
  await page.evaluate(f => window.toyPress(f), 740)
  await page.waitForFunction(() => document.getElementById('cal').textContent.includes('שונה'))
  for (let i = 0; i < 8; i++) {
    for (let k = 0; k < 2; k++) await page.evaluate(f => window.toyPress(f), SCALE[i] * (k ? 1.003 : 1))
    if (i < 7) await page.waitForFunction(n => document.getElementById('cal').textContent.includes('כפתור ' + n), i + 2, {timeout: 4000})
  }
  await page.waitForFunction(() => document.getElementById('cal').textContent.includes('כוילו'), null, {timeout: 4000})
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('habeat.guitar-calibration.v1')))
  assert.equal(Object.keys(saved.notes).length, 8)
  SCALE.forEach((f, i) => assert.ok(Math.abs(1200 * Math.log2(saved.notes[i + 1] / f)) < 20, 'button ' + (i + 1)))
  assert.equal(await page.evaluate(() => document.getElementById('ready').textContent), '🎸 מכויל')

  // Check mode shows the recognised button.
  await page.locator('#testBtn').click()
  await page.evaluate(f => window.toyPress(f), SCALE[5])
  await page.waitForFunction(() => document.getElementById('cal').textContent === 'זוהה: כפתור 6')
  await page.evaluate(f => window.toyPress(f), SCALE[7])
  await page.waitForFunction(() => document.getElementById('cal').textContent === 'זוהה: כפתור 8')
  await page.locator('#close').click()
  await page.waitForURL(base + '/band-together')
  await page.locator('#together').waitFor()
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('habeat.guitar-calibration.v1'))), saved)

  // Component test only. Keep the original fret trainer mounted just for
  // its local interaction checks. The real dialog exit is exercised above.
  await page.goto(base + '/guitar')
  await page.evaluate(() => navigation.addEventListener('navigate', event => {
    if (new URL(event.destination.url).pathname === '/band-together') event.preventDefault()
  }, {once: true}))
  await page.locator('#close').click()
  await page.locator('#voice').uncheck()

  // Guided game: a wrong button gets a gentle retry, the right one a success.
  await page.locator('#start').click()
  await page.waitForFunction(() => window.__guitar.target)
  const target = await page.evaluate(() => window.__guitar.target)
  assert.ok(target >= 1 && target <= 5)
  const wrong = target === 1 ? 2 : 1
  await page.evaluate(f => window.toyPress(f), SCALE[wrong - 1])
  await page.waitForFunction(w => document.getElementById('say').textContent.includes('זה כפתור ' + w), wrong)
  await page.evaluate(f => window.toyPress(f), SCALE[target - 1])
  await page.waitForFunction(() => document.getElementById('say').textContent === 'כל הכבוד!')
  assert.equal(await page.locator('#stars').textContent(), '⭐ 1')
  await page.waitForFunction(t => window.__guitar.target && window.__guitar.target !== t, target, {timeout: 4000})

  // Free play lights whichever button was pressed.
  await page.locator('#stop').click()
  await page.locator('#free').click()
  await page.evaluate(f => window.toyPress(f), SCALE[6])
  await page.waitForFunction(() => document.getElementById('big').textContent === '7')
  await page.locator('#stop').click()

  // Calibration survives a reload and the game can start straight away.
  await page.reload()
  assert.equal(await page.locator('#start').isDisabled(), false)
  assert.deepEqual(errors, [])
  console.log('PASS guitar: 8-button calibration, mismatch retry, saved map, check mode, wrong/right button, free play, no scroll at 4 sizes. Software microphone only; no physical guitar tested.')
} finally { await browser.close() }
