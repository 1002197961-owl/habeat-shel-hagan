import test from 'node:test'
import assert from 'node:assert/strict'
import {pitch, classify, createOnset, createCalibration, validMap, serialize, nextTarget, levelButtons, cents} from '../public/guitar-listen.mjs'

const RATE = 48000, N = 4096
// A toy-like tone: square-ish wave with harmonics, a little noise.
function tone(f, {shape = 'square', amp = 0.2, noise = 0.01, seed = 1} = {}) {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5
  const x = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const p = (i * f / RATE) % 1
    const v = shape === 'square' ? (p < 0.5 ? 1 : -1) : shape === 'saw' ? 2 * p - 1 : Math.sin(2 * Math.PI * p)
    x[i] = amp * v + noise * rnd()
  }
  return x
}
// Eight buttons of a toy: C major scale C5..C6 (includes the octave pair 1 and 8).
const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5]

test('pitch finds each toy note within 15 cents, for several wave shapes', () => {
  for (const shape of ['square', 'saw', 'sine'])
    for (const f of [...SCALE, 262, 196, 1568]) {
      const r = pitch(tone(f, {shape}), RATE)
      assert.ok(r.f, `${shape} ${f}`)
      assert.ok(Math.abs(cents(r.f, f)) < 15, `${shape} ${f} -> ${r.f}`)
    }
})

test('quiet input and noise are not notes', () => {
  assert.equal(pitch(tone(523, {amp: 0.003, noise: 0}), RATE).f, null)
  const noise = tone(1, {amp: 0, noise: 0.4, seed: 7})
  assert.equal(pitch(noise, RATE).f, null)
})

test('a chord (strum lever) is not taken as one button', () => {
  const a = tone(523.25, {shape: 'sine'}), b = tone(659.25, {shape: 'sine', seed: 3}), c = tone(783.99, {shape: 'sine', seed: 5})
  const mix = a.map((v, i) => (v + b[i] + c[i]) / 3)
  const r = pitch(mix, RATE)
  const map = Object.fromEntries(SCALE.map((f, i) => [i + 1, f]))
  // Either unpitched, or not a confident single button.
  assert.ok(!r.f || classify(r.f, map) === null || Math.abs(cents(r.f, 130.8)) < 60)
})

test('calibration needs two matching presses per button, in order', () => {
  const cal = createCalibration()
  assert.equal(cal.button, 1)
  assert.equal(cal.feed(523).status, 'again')
  assert.equal(cal.feed(600).status, 'different')
  assert.equal(cal.presses, 0)
  cal.feed(523); assert.deepEqual(cal.feed(524).status, 'next')
  assert.equal(cal.button, 2)
  const clash = cal.feed(525)
  assert.equal(clash.status, 'too-close'); assert.equal(clash.other, 1)
  for (const f of SCALE.slice(1)) { cal.feed(f); cal.feed(f * 1.002) }
  assert.ok(cal.done)
  assert.equal(Object.keys(cal.map).length, 8)
})

test('after calibration every button, including the octave pair, is recognised; others are not', () => {
  const map = Object.fromEntries(SCALE.map((f, i) => [i + 1, f]))
  SCALE.forEach((f, i) => {
    const r = pitch(tone(f * 1.004), RATE)
    assert.equal(classify(r.f, map), i + 1)
  })
  assert.equal(classify(740, map), null) // between buttons 4 and 5
  assert.equal(classify(300, map), null) // far from all
})

test('one press gives exactly one event, even when held', () => {
  const on = createOnset(), map = {f: 523}, q = {f: null}
  let events = 0, t = 0
  for (let i = 0; i < 20; i++) if (on.feed(map, t += 43) !== null) events++
  for (let i = 0; i < 3; i++) on.feed(q, t += 43)
  for (let i = 0; i < 6; i++) if (on.feed(map, t += 43) !== null) events++
  assert.equal(events, 2)
})

test('mute ignores a sound that is already playing', () => {
  const on = createOnset()
  on.mute()
  let t = 0, got = null
  for (let i = 0; i < 8; i++) got ??= on.feed({f: 784}, t += 43)
  assert.equal(got, null)
})

test('saved calibration is validated before use', () => {
  const map = Object.fromEntries(SCALE.map((f, i) => [i + 1, f]))
  assert.deepEqual(validMap(JSON.parse(JSON.stringify(serialize(map)))), map)
  assert.equal(validMap({version: 1, notes: {...map, 8: 523.3}}), null)
  assert.equal(validMap({version: 2, notes: map}), null)
  assert.equal(validMap(null), null)
})

test('targets stay inside the level and never repeat back to back', () => {
  assert.deepEqual(levelButtons(3), [1, 2, 3])
  assert.equal(levelButtons(8).length, 8)
  let prev = null
  for (let i = 0; i < 200; i++) {
    const t = nextTarget(levelButtons(5), prev)
    assert.ok(t >= 1 && t <= 5); assert.notEqual(t, prev); prev = t
  }
})
