// Listening logic for the toy guitar's eight fret buttons. Pure functions only:
// no microphone, storage or DOM here, so the same code runs in tests.
// Each button of the toy plays one fixed pitch. Calibration records that pitch
// (two presses per button); play compares a new note with the eight saved ones.

export const BUTTONS = 8
export const STORAGE_KEY = 'habeat.guitar-calibration.v1'

export const cents = (a, b) => 1200 * Math.log2(a / b)

// Autocorrelation pitch estimate. Returns {f, rms}; f is null for quiet,
// noisy or unpitched input (speech, claps, the strum lever's chord).
export function pitch(x, rate, {minHz = 85, maxHz = 2000, gate = 0.009, clarity = 0.8} = {}) {
  let mean = 0
  for (const v of x) mean += v
  mean /= x.length
  let energy = 0
  for (let i = 0; i < x.length; i++) { const q = x[i] - mean; energy += q * q }
  const rms = Math.sqrt(energy / x.length)
  if (rms < gate) return {f: null, rms}
  const lo = Math.max(2, Math.floor(rate / maxHz))
  const hi = Math.min(Math.floor(rate / minHz), Math.floor(x.length / 3))
  const c = new Float32Array(hi + 2)
  for (let lag = lo; lag <= hi + 1; lag++) {
    let v = 0, a = 0, b = 0
    for (let i = 0; i < x.length - hi - 1; i += 2) {
      const u = x[i] - mean, w = x[i + lag] - mean
      v += u * w; a += u * u; b += w * w
    }
    c[lag] = v / Math.sqrt(a * b || 1)
  }
  let best = -1
  for (let lag = lo + 1; lag <= hi; lag++) {
    if (c[lag] > clarity && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) { best = lag; break }
  }
  if (best < 0) return {f: null, rms}
  const den = c[best - 1] - 2 * c[best] + c[best + 1]
  const delta = den ? 0.5 * (c[best - 1] - c[best + 1]) / den : 0
  return {f: rate / (best + Math.max(-0.5, Math.min(0.5, delta))), rms}
}

// Nearest saved button within `tolerance` cents, and clearly nearer than the
// runner-up. Otherwise null: an unclear sound is never counted as a button.
export function classify(f, map, tolerance = 40) {
  if (!Number.isFinite(f) || f <= 0) return null
  const ranked = Object.entries(map)
    .filter(([, v]) => Number.isFinite(v) && v > 0)
    .map(([k, v]) => [+k, Math.abs(cents(f, v))])
    .sort((x, y) => x[1] - y[1])
  if (!ranked.length || ranked[0][1] > tolerance) return null
  if (ranked.length > 1 && ranked[1][1] - ranked[0][1] < 28) return null
  return ranked[0][0]
}

// Turns analyser frames into one event per press: a steady pitch for 4 frames,
// then nothing more until the sound stops (so a held button counts once).
export function createOnset({frames = 4, quietFrames = 3, spread = 27, gapMs = 230} = {}) {
  let stable = [], armed = true, quiet = 0, last = -Infinity
  return {
    feed({f}, t) {
      if (!f) {
        if (++quiet >= quietFrames) { armed = true; stable = [] }
        return null
      }
      quiet = 0
      if (!armed) return null
      if (stable.length && Math.abs(cents(f, stable[stable.length - 1])) >= spread) stable = []
      stable.push(f)
      if (stable.length < frames) return null
      const sorted = stable.slice(-frames).sort((a, b) => a - b)
      const median = sorted[Math.floor(frames / 2)]
      stable = []
      armed = false
      if (t - last < gapMs) return null
      last = t
      return median
    },
    reset() { stable = []; armed = true; quiet = 0 },
    // Ignore what is sounding now (the app's own chime or speech).
    mute() { stable = []; armed = false; quiet = 0 }
  }
}

// Two matching presses per button, in order 1..8.
export function createCalibration(count = BUTTONS) {
  const map = {}
  let index = 0, samples = []
  return {
    get button() { return index < count ? index + 1 : null },
    get presses() { return samples.length },
    get done() { return index >= count },
    get map() { return {...map} },
    feed(f) {
      if (index >= count) return {status: 'done', map: {...map}}
      const button = index + 1
      const clash = Object.entries(map).find(([, v]) => Math.abs(cents(v, f)) < 67)
      if (clash) { samples = []; return {status: 'too-close', button, other: +clash[0]} }
      if (samples.length && Math.abs(cents(f, samples[0])) > 35) {
        samples = []
        return {status: 'different', button}
      }
      samples.push(f)
      if (samples.length < 2) return {status: 'again', button}
      map[button] = Math.sqrt(samples[0] * samples[1])
      samples = []
      index++
      return index >= count ? {status: 'done', button, map: {...map}} : {status: 'next', button, next: index + 1}
    }
  }
}

export function validMap(value, count = BUTTONS) {
  if (!value || value.version !== 1 || !value.notes) return null
  const out = {}
  for (let b = 1; b <= count; b++) {
    const f = value.notes[b]
    if (!Number.isFinite(f) || f < 60 || f > 2500) return null
    out[b] = f
  }
  const list = Object.values(out)
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      if (Math.abs(cents(list[i], list[j])) < 67) return null
  return out
}

export const serialize = map => ({version: 1, notes: map, savedAt: new Date().toISOString()})

// Next target: within the chosen buttons, never the same one twice in a row.
export function nextTarget(buttons, previous, random = Math.random) {
  const choices = buttons.length > 1 ? buttons.filter(b => b !== previous) : buttons
  return choices[Math.floor(random() * choices.length)]
}

export const levelButtons = level => level === 3 ? [1, 2, 3] : level === 5 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7, 8]
