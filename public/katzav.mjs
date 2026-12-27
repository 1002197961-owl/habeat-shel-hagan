/* The same event-driven puppet serves the drum lesson and the ensemble.
   Local coordinates refer to the locked 335 x 333 front art. No camera,
   microphone, network requests for speech or synthetic player input here. */
const art = '/assets/characters/front/Front_R_v1.png'
const clamp = n => Math.max(0, Math.min(1, n))
const ease = n => (1 - Math.cos(Math.PI * clamp(n))) / 2
const ink = '#1e1b4b'

export function figure(id) {
  // Keep the original texture, silhouette and chest. The striking arm has a
  // shoulder, elbow, wrist and cupped hand so it can reach a fixed surface.
  const ref = key => 'url(#' + id + key + ')'
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 450 355" width="100%" height="100%" aria-hidden="true" style="display:block;overflow:visible">
    <defs>
      <clipPath id="${id}torso"><path d="M102 138 Q165 112 214 136 Q240 145 243 176 Q242 205 250 226 L241 250 L310 299 L303 331 H12 V156 Z"/></clipPath>
      <clipPath id="${id}head"><path d="M27 4H292V133L230 136 Q175 153 117 137 L27 130Z"/></clipPath>
      <radialGradient id="${id}skin" cx=".43" cy=".29" r=".72"><stop stop-color="#ff9870"/><stop offset=".54" stop-color="#f56b4f"/><stop offset=".86" stop-color="#d64b38"/><stop offset="1" stop-color="#af3629"/></radialGradient>
      <linearGradient id="${id}coral" gradientUnits="userSpaceOnUse" x1="254" y1="147" x2="232" y2="205"><stop stop-color="#cf4732"/><stop offset=".4" stop-color="#ff7954"/><stop offset=".76" stop-color="#e25b41"/><stop offset="1" stop-color="#b53628"/></linearGradient>
      <linearGradient id="${id}forearm" data-part="light" gradientUnits="userSpaceOnUse">
        <stop stop-color="#ee6244"/><stop offset=".34" stop-color="#fd805d"/><stop offset=".65" stop-color="#e85a44"/><stop offset="1" stop-color="#bd3e2f"/>
      </linearGradient>
      <linearGradient id="${id}rim"><stop stop-color="#a43931"/><stop offset=".18" stop-color="#ff7250"/><stop offset=".47" stop-color="#ff9974"/><stop offset=".82" stop-color="#f24e3b"/><stop offset="1" stop-color="#ab302a"/></linearGradient>
      <linearGradient id="${id}edge" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff6ce"/><stop offset=".62" stop-color="#ffd182"/><stop offset="1" stop-color="#ef9144"/></linearGradient>
      <radialGradient id="${id}shine" cx=".34" cy=".05" r=".75"><stop stop-color="#fff" stop-opacity=".56"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}lid" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ea6d48"/><stop offset="1" stop-color="#ffa171"/></linearGradient>
    </defs>
    <ellipse fill="#39304c" opacity=".09" cx="190" cy="322" rx="152" ry="13"/>
    <path fill="#ac3627" d="M101 146L127 125H212L237 149L166 181Z"/><g clip-path="${ref('torso')}"><image xlink:href="${art}" width="335" height="333"/></g>
    <g data-part="head">
      <g clip-path="${ref('head')}"><image xlink:href="${art}" width="335" height="333"/></g>
      <g data-part="eyes" opacity="0" fill="${ref('lid')}">
        <path d="M127 86Q128 57 154 65Q170 70 167 94Q143 105 127 86M207 91Q208 63 224 62Q241 60 240 86Q226 101 207 91"/>
        <path d="M133 82 Q149 97 163 84M211 83 Q224 93 236 79" stroke="#652e22" fill="none" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g data-part="mouth" opacity="0">
        <path data-part="lips" d="" fill="#622327" stroke="#813322" stroke-width="1.4"/>
        <path data-part="tongue" d="" fill="#ff847b"/>
        <path data-part="teeth" d="" fill="#fff6df"/>
      </g>
    </g>
    <g data-part="instrument">
      <ellipse cx="332" cy="332" rx="95" ry="12" fill="#30254d" opacity=".12"/>
      <path d="M248 270 L260 312 C265 344 397 344 403 312 L416 270Z" fill="#172a48"/>
      <path d="M239 249 L246 299 C254 336 409 336 418 299 L425 249Z" fill="${ref('rim')}"/>
      <path d="M245 276 C271 314 393 314 419 276L417 288C394 324 269 324 247 288Z" fill="#932e2a" opacity=".45"/>
      <path d="M240 249L242 267 C247 308 415 308 422 267L424 249Z" fill="${ref('edge')}"/>
      <ellipse cx="332" cy="251" rx="93" ry="36" fill="#c33b2e"/>
      <ellipse cx="332" cy="246" rx="94" ry="36" fill="#ff865d"/>
      <ellipse cx="332" cy="246" rx="88" ry="32" fill="#fff1ce" stroke="#ffe5af" stroke-width="3"/>
      <ellipse data-part="pad" cx="332" cy="246" rx="80" ry="27" fill="#ffbb65"/>
      <ellipse cx="332" cy="246" rx="80" ry="27" fill="${ref('shine')}"/>
      <ellipse data-part="wave" cx="332" cy="246" rx="79" ry="26" stroke="white" stroke-width="4" fill="none" opacity="0"/>
      <ellipse data-part="shadow" cx="317" cy="244" rx="26" ry="8" fill="#402039" opacity=".15"/>
      <circle cx="332" cy="301" r="26" fill="#192840" stroke="#ffbf7f" stroke-width="3"/>
      <circle data-part="badge" cx="332" cy="301" r="21" fill="#ffbb65"/>
      <text data-part="symbol" x="332" y="310" font-family="Arial,sans-serif" font-weight="900" text-anchor="middle" fill="${ink}" font-size="26">●</text>
    </g>
    <g data-part="arm">
      <path data-part="upper" fill="none" stroke="${ref('coral')}" stroke-width="46" stroke-linecap="round"/>
      <path data-part="fore" fill="none" stroke="${ref('forearm')}" stroke-width="43" stroke-linecap="round"/>
      <g data-part="hand">
        <path fill="${ref('skin')}" d="M-27 -1 C-27 -24 -12 -31 5 -27 Q26 -25 35 -6 C42 7 37 16 29 16 Q27 26 17 25 Q11 33 0 29 Q-14 28 -23 15Z"/>
        <path d="M28 17 Q29 11 24 6 M17 25 Q19 19 14 13 M1 29 Q5 25 1 17" stroke="#ae352b" opacity=".54" fill="none" stroke-linecap="round" stroke-width="2.3"/>
        <path d="M-26 -6 Q-22 -19 -8 -10 Q7 2 1 10 Q-6 18 -17 6 L-23 5" fill="${ref('skin')}"/>
      </g>
    </g>
    <g data-part="echo" fill="none" stroke="#dc5c37" stroke-width="7" stroke-linecap="round" opacity="0"><path d="M387 203l10-16M401 215l18-8M368 197l2-16"/></g>
    <g data-part="joy" opacity="0" fill="#ffbd37"><path d="M75 18Q79 43 97 44Q79 47 75 67Q71 47 52 44Q71 42 75 18M289 26Q293 44 308 46Q292 48 289 65Q286 48 271 46Q286 43 289 26"/></g>
  </svg>`
}

let serial = 0
export function mountKatzav(host) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const id = 'kr' + (++serial)
  host.innerHTML = figure(id)
  const parts = Object.fromEntries(Array.from(host.querySelectorAll('[data-part]'), el => [el.dataset.part,el]))
  const attr = (part, key, value) => parts[part].setAttribute(key, String(value))
  let stage = null
  let frame = 0, start = 0, action = 'idle', duration = 0, invited = false
  let pad = ['#ffbb65','●'], flash = null, speaking = null, rounded = null, viseme = null, disposed = false
  const display = ([color, symbol]) => {
    attr('pad','fill',color); attr('badge','fill',color)
    parts.symbol.textContent = symbol
  }
  function cue(color,symbol) {
    pad = [color,symbol]
    if (!flash) {
      display(pad)
      // Idle has no animation loop. A newly selected pad still needs one paint.
      if (stage && !frame) frame=requestAnimationFrame(draw)
    }
  }
  function face(open,u) {
    attr('mouth','opacity',open > .07 ? 1 : 0)
    if (open <= .07) return
    attr('mouth','transform',`translate(185 108) scale(${1-u*.58} ${1-u*.19}) translate(-185 -108)`)
    attr('teeth','opacity',1-u)
    attr('tongue','opacity',1-u*.85)
    const h = 4 + 13 * open
    attr('lips','d',`M155 104 Q181 115 216 103 Q185 ${115+2*h} 155 104Z`)
    attr('teeth','d',`M162 107 Q185 114 210 106 Q187 ${114+Math.min(7,h*.55)} 162 107Z`)
    attr('tongue','d',`M172 ${108+h*.86} Q184 ${103+h*.55} 199 ${107+h*.86} Q186 ${111+h*1.15} 172 ${108+h*.86}`)
  }
  function draw(now) {
    frame = 0
    if (disposed) return
    const t = Math.max(0,now-start), reduced = motion.matches
    const f = duration ? clamp(t/duration) : 1
    const lifting = action === 'prepare', strike = action === 'strike'
    const happy = action === 'success', hit = ['heard','hint','correct','success'].includes(action)
    const impact = strike || hit
    const talk = speaking ? clamp(speaking()) : 0
    const lift = lifting ? ease(f/.54) - ease((f-.54)/.46) : 0
    const tap = strike ? 1-ease((t-42)/190) : lifting ? ease((f-.55)/.45) : 0
    const bounce = happy ? Math.sin(f*Math.PI*2)**2 : 0
    const nod = hit ? Math.sin(Math.PI*clamp(t/270)) : 0
    const handoff = action === 'wait' ? Math.sin(f*Math.PI) : 0
    const hint = action === 'hint' ? Math.sin(f*Math.PI) : 0
    const blink = (happy && f>.12 && f<.27) || (action === 'wait' && f>.2 && f<.32)
    let x = 302, y = invited ? 162 : 175, turn = -7, tilt = 0, dy = 0
    if (!reduced) {
      x += 13*tap - 9*lift + 15*hint - 14*bounce + 17*handoff
      y += 41*tap - 53*lift + 17*hint - 58*bounce - 28*handoff - 10*nod
      turn += 12*tap - 30*lift - 50*handoff - 38*bounce
      tilt = 4*lift + 6*tap - 4*handoff + 5*hint - 3*bounce - 2*talk
      dy = 6*tap + 6*nod - 10*bounce - 3*talk
    } else if (strike && f < .58) { x=315; y=216 }
    // Solve a two-link elbow with a fixed shoulder, elbow below the wrist.
    const sx=228,sy=165,dx=x-sx,dyArm=y-sy,len=Math.hypot(dx,dyArm)
    const bend=Math.sqrt(Math.max(0,55*55-len*len/4))
    const ex=sx+dx/2-bend*dyArm/len,ey=sy+dyArm/2+bend*dx/len
    const norm=Math.hypot(x-ex,y-ey)
    const ux=(y-ey)*22/norm, uy=(ex-x)*22/norm
    for (const [key,value] of Object.entries({x1:ex+ux, x2:ex-ux, y1:ey+uy, y2:ey-uy})) attr('light',key,value)
    attr('upper','d',`M${sx} ${sy} Q${sx*.6+ex*.4+7} ${sy*.6+ey*.4-4} ${ex} ${ey}`)
    attr('fore','d',`M${ex} ${ey} Q${(ex+x)/2+3} ${(ey+y)/2+4} ${x} ${y}`)
    attr('hand','transform',`translate(${x} ${y}) rotate(${turn})`)
    attr('head','transform',`translate(0 ${dy}) rotate(${tilt} 177 147)`)
    attr('eyes','opacity',!reduced && blink ? 1 : 0)
    attr('shadow','opacity',.07+.22*tap)
    attr('wave','opacity',impact && t<240 ? 1 : 0)
    attr('echo','opacity',impact && t<230 ? 1 : 0)
    attr('joy','opacity',happy && f < .88 ? 1 : 0)
    const roundness=rounded ? clamp(rounded()) : 0
    face(reduced ? 0 : speaking ? talk : .64*bounce,roundness)
    if (flash && t>=240) { flash=null; display(pad) }
    // Both renderers follow the existing audio clock and the same validated
    // input decision. Keep the SVG current for immediate context-loss recovery.
    if (stage) {
      const [color,symbol]=flash || pad
      if (!stage.render({
        action, f, t, lift, tap, bounce, invited, talk, rounded:roundness, shapes:viseme?.(),
        reduced, speaking:!!speaking, color, symbol, impact, success:happy,
        nod, hint, handoff, blink,
      })) stage=null
    }
    if (f===1 && !lifting) {
      action = invited ? 'listening' : 'idle'
      host.dataset.pose = action
    }
    if (f<1 || speaking) frame=requestAnimationFrame(draw)
  }
  function run(next,ms) {
    if (disposed) return
    action=next; duration=ms; start=performance.now()
    host.dataset.pose=next
    cancelAnimationFrame(frame); draw(start)
  }
  function reset() {
    speaking=null; rounded=null; viseme=null; invited=false; flash=null
    delete host.dataset.speaking
    cue('#ffbb65','●'); run('idle',0)
  }
  reset()
  // The standalone ensemble and the Next route use the same optional ESM
  // bundle. Never block speech, the SVG, or MIDI setup on WebGL or the rig.
  async function enhance() {
    if (typeof document==='undefined' || host.nodeType!==1) return
    host.dataset.rigLoading='true'
    try {
      const {createStage}=await import(/* webpackIgnore: true */ '/katzav-stage.mjs')
      if (disposed) return
      const loaded=await createStage(host)
      if (disposed) { loaded?.dispose(); return }
      if (!loaded) return
      stage=loaded
      cancelAnimationFrame(frame)
      draw(performance.now())
    } catch {
      stage?.dispose()
      stage=null
    } finally {
      if (!disposed) delete host.dataset.rigLoading
    }
  }
  void enhance()
  return {
    cue, reset,
    prepare(ms) { invited=false; flash=null; display(pad); run('prepare', ms) },
    strike(color,symbol) { invited=false; flash=null; cue(color,symbol); run('strike',245) },
    wait() { invited=true; flash=null; display(pad); run('wait',540) },
    react(kind,color,symbol) {
      if (kind==='success') invited=false
      flash=[color,symbol]; display(flash)
      run(kind,kind==='success'?1150:kind==='hint'?620:630)
    },
    speak(level,round,shape) {
      speaking=level; rounded=round; viseme=shape
      if (level) host.dataset.speaking='true'
      else delete host.dataset.speaking
      cancelAnimationFrame(frame); draw(performance.now())
    },
    destroy() {
      disposed=true; cancelAnimationFrame(frame)
      speaking=null; rounded=null; viseme=null
      stage?.dispose(); stage=null
      delete host.dataset.rigLoading
      host.replaceChildren()
    }
  }
}
