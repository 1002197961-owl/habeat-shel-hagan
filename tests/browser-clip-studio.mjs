// Run against a local build with node tests/browser-clip-studio.mjs.
// Chromium supplies synthetic devices. Only the exported fixtures go to disk.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir, stat} from 'node:fs/promises'
import {extname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const url = new URL(process.env.STUDIO_URL || 'http://127.0.0.1:4189/recording')
const output = fileURLToPath(new URL('../test-results/clip-studio/', import.meta.url))
const album = fileURLToPath(new URL('../public/studio/media/f65.jpg', import.meta.url))
const errors = []
const button = (scope, name) => scope.getByRole('button', {name, exact: true})

// Decode actual pixels so a valid but empty video track cannot pass the test.
function sample(file, time) {
  const pixels = execFileSync('ffmpeg', [
    '-v', 'error', '-i', file, '-ss', String(time), '-frames:v', '1', '-vf', 'scale=96:54',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'
  ])
  assert.equal(pixels.length, 96 * 54 * 3)
  return pixels
}
function difference(a, b) {
  return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length
}
function inspectMovie(file, kind) {
  // MediaRecorder WebM files may omit the container duration. Check both
  // packet timelines instead, so a silent or truncated export cannot pass.
  const {streams, packets} = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'stream=index,codec_name,codec_type:packet=stream_index,pts_time',
    '-of', 'json', file
  ], {encoding: 'utf8'}))
  assert.deepEqual(streams.map(s => s.codec_type).sort(), ['audio', 'video'])
  const spans = streams.map(({index, codec_name}) => {
    const times = packets.filter(p => p.stream_index === index).map(p => Number(p.pts_time))
    assert.ok(times.length > 10, 'Too few packets for ' + codec_name)
    const seconds = Math.max(...times) - Math.min(...times)
    assert.ok(seconds > 4.5 && seconds < 9, codec_name + ' duration: ' + seconds)
    return seconds
  })
  assert.ok(Math.abs(spans[0] - spans[1]) < 0.8, 'Audio/video duration mismatch: ' + spans)
  // Decode the complete movie. Inspect actual PCM, not the mere presence of a stream.
  const pcm = execFileSync('ffmpeg', [
    '-v', 'error', '-xerror', '-i', file, '-map', '0:v:0', '-vf', 'setpts=N', '-f', 'null', '-',
    '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'
  ])
  let peak = 0
  for (let i = 0; i < pcm.length; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)))
  assert.ok(peak > 150, 'No audible samples in export')
  // There are six equal segments. Compare two instants in the first
  // segment, then the next segment where the source video resumes.
  const segment = Math.max(...spans) / 6
  const early = sample(file, segment * .25)
  const late = sample(file, segment * 1.5)
  if (kind !== 'video') {
    assert.ok(difference(early, sample(album, 0)) < 15, 'Missing imported still at the start of ' + kind)
  } else {
    const inMotion = sample(file, segment * .75)
    assert.ok(difference(early, inMotion) > .3, 'Animated notes over the still did not move')
  }
  assert.ok(difference(early, late) > 5, 'No scene change in ' + kind)
  console.log(file, {codecs: streams.map(s => s.codec_name), seconds: spans, peak})
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
})
try {
  await mkdir(output, {recursive: true})
  const page = await browser.newPage({viewport: {width: 1366, height: 768}, acceptDownloads: true})
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', dialog => dialog.accept())
  await page.addInitScript(() => {
    if (window === top) {
      window.captureRequests = []
      window.captureTracks = []
      window.mockShares = []
    }
    Object.defineProperty(navigator, 'canShare', {value: data => data.files?.length === 1})
    Object.defineProperty(navigator, 'share', {value: async data =>
      top.mockShares.push(data.files.map(file => [file.type, file.size]))})
    const devices = navigator.mediaDevices
    if (!devices) return
    const capture = devices.getUserMedia.bind(devices)
    devices.getUserMedia = async constraints => {
      top.captureRequests.push([!!constraints.audio, !!constraints.video])
      const stream = await capture(constraints)
      top.captureTracks.push(...stream.getTracks())
      return stream
    }
  })
  await page.goto(url.href)
  const requests = () => page.evaluate(() => window.captureRequests)
  const stopped = () => page.waitForFunction(() =>
    window.captureTracks.length && window.captureTracks.every(track => track.readyState === 'ended'))
  const host = page.locator('iframe[src*="/studio/index.html"]')
  const studio = host.contentFrame()
  const tab = name => button(studio.locator('#nav'), name).click()
  const expected = []
  async function render(kind) {
    await button(studio, 'יוצרים קליפ').click()
    const link = studio.locator('#modal #download')
    await link.waitFor({timeout: 45000})
    assert.match(await link.innerText(), /שמירה במכשיר/)
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()])
    const suffix = extname(download.suggestedFilename())
    assert.ok(['.webm', '.mp4'].includes(suffix), 'Wrong video file extension: ' + suffix)
    const destination = join(output, kind + suffix)
    await download.saveAs(destination)
    inspectMovie(destination, kind)
    await page.keyboard.press('Escape')
    await link.waitFor({state: 'hidden'})
    return ['video/' + suffix.slice(1), (await stat(destination)).size]
  }
  for (const kind of ['video', 'audio']) {
    const video = kind === 'video'
    if (!video) await page.setViewportSize({width: 390, height: 844})
    await page.getByRole('button', {name: video ? /וידאו$/ : /קול$/}).click()
    assert.deepEqual(await requests(), expected, 'Changing modes must not open a device')
    await page.locator('[data-record-action="start"]').click()
    const stop = page.locator('[data-record-action="stop"]')
    await stop.waitFor()
    // Keep the recorder running past one whole scene to test a scene boundary.
    await page.waitForTimeout(5700)
    await stop.click()
    const entry = button(page, 'לסטודיו')
    await entry.waitFor()
    expected.push([true, video])
    await stopped()
    await entry.click()
    await studio.locator('body[data-ready="true"] #video[src^="blob:"]').waitFor({state: 'attached'})
    assert.deepEqual(await requests(), expected, 'Opening a recording must not request permissions')
    await tab('תמונות')
    if (video) {
      await button(studio.locator('#shelf'), 'מצלמים').click()
      await studio.locator('#shot').click()
      expected.push([false, true])
      await stopped()
    } else {
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        button(studio.locator('#shelf'), 'בוחרים מהמכשיר').click()
      ])
      assert.equal(await chooser.element().getAttribute('id'), 'files')
      await chooser.setFiles(album)
    }
    const photo = studio.locator('#photo[src^="blob:"]')
    await photo.waitFor()
    await photo.evaluate(el => el.decode())
    assert.deepEqual(await requests(), expected)
    if (video) {
      await tab('מדבקות')
      await button(studio.locator('#shelf'), 'הוספת כוכב').click()
      await studio.locator('#layers .piece.selected').waitFor()
      await studio.locator('#larger').click()
      await studio.locator('#done').click()
      await tab('מסגרות')
      await studio.locator('[data-frame="0"]').click()
      await studio.locator('#frame .borderDesign').waitFor()
      await tab('אנימציות')
      await studio.locator('[data-fx="1"]').click()
      await studio.locator('#moving .animated').first().waitFor({state: 'attached'})
    }
    let latest = await render(kind)
    if (!video) {
      await page.setViewportSize({width: 1280, height: 800})
      await studio.locator('#mix').click()
      await studio.locator('[data-take="1"]').click()
      await studio.locator('body[data-ready="true"] #extra[src^="blob:"]').waitFor({state: 'attached'})
      await studio.locator('#strip [data-pos="1"]').click()
      await tab('רקעים')
      await studio.locator('[data-bg="0"]').click()
      await studio.locator('#land.w0').waitFor()
      latest = await render('mixed')
    }
    if (video) await studio.locator('#back').click()
    else await page.goBack()
    await host.waitFor({state: 'detached'})
    await page.locator('[data-clip-id][data-kind="' + kind + '"]').first().waitFor()
    assert.equal(await page.locator('[data-clip-id]').count(), video ? 2 : 5,
      'Each exported clip must be retained alongside its original')
    await button(page.locator('[data-clip-id]').first(), 'שיתוף').click()
    assert.deepEqual(await page.evaluate(() => window.mockShares.at(-1)), [latest],
      'The retained clip should share a file matching the latest export')
    assert.deepEqual(await requests(), expected)
    await stopped()
    assert.deepEqual(errors, [])
  }
  console.log('PASS: synthetic inputs, capture/import, effects, three exports, mock share, cleanup and return')
} finally {
  await browser.close()
}
